import type { QuestCatalogEntry } from './wikiCatalogTypes'
import {
  addCalendarDays,
  TIBIA_GAME_TIMEZONE,
  zonedDateParts,
  zonedLocalToUtcMs,
} from '../tibiaTimeZone'

export type QuestSeasonality = {
  activeNow: boolean
  availableFrom: Date | null
  availableUntil: Date | null
  /** Raw wiki time when parsing failed but time is present. */
  unparsed: boolean
}

const MONTHS: Record<string, number> = {
  january: 0,
  february: 1,
  march: 2,
  april: 3,
  may: 4,
  june: 5,
  july: 6,
  august: 7,
  september: 8,
  october: 9,
  november: 10,
  december: 11,
}

function stripWikiNoise(raw: string): string {
  return raw
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\[\[[^\]]+\]\]/g, '')
    .replace(/\{\{[^}]+\}\}/g, '')
    .trim()
}

function ordinalDay(s: string): number | null {
  const m = s.trim().match(/^(\d{1,2})(?:st|nd|rd|th)?$/i)
  if (!m) return null
  const d = Number(m[1])
  return d >= 1 && d <= 31 ? d : null
}

function parseMonthDayToken(token: string): { month: number; day: number } | null {
  const t = token.trim().replace(/\.$/, '')
  const m = t.match(/^([A-Za-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?$/i)
  if (!m) return null
  const month = MONTHS[m[1]!.toLowerCase()]
  const day = ordinalDay(m[2]!)
  if (month == null || day == null) return null
  return { month, day }
}

/** Range like "April 16th–23rd" or "January 14–February 12". */
function parseDateRangePart(part: string): { start: { month: number; day: number }; end: { month: number; day: number } } | null {
  const cleaned = part.replace(/\(\+[^)]+\)/g, '').trim()
  const dash = cleaned.match(/^(.+?)[\u2013\u2014-]\s*(.+)$/)
  if (!dash) return null

  const left = dash[1]!.trim()
  const right = dash[2]!.trim()

  const leftMd = parseMonthDayToken(left)
  if (!leftMd) return null

  const rightMd = parseMonthDayToken(right)
  if (rightMd) {
    return { start: leftMd, end: rightMd }
  }

  const dayOnly = ordinalDay(right)
  if (dayOnly == null) return null
  return { start: leftMd, end: { month: leftMd.month, day: dayOnly } }
}

function dateAt(year: number, month: number, day: number): Date {
  return new Date(
    zonedLocalToUtcMs({ year, month: month + 1, day }, 0, 0, 0, TIBIA_GAME_TIMEZONE),
  )
}

function rangeBoundsForYear(
  range: { start: { month: number; day: number }; end: { month: number; day: number } },
  year: number,
): { from: Date; until: Date } {
  const from = dateAt(year, range.start.month, range.start.day)
  let untilYear = year
  if (
    range.end.month < range.start.month ||
    (range.end.month === range.start.month && range.end.day < range.start.day)
  ) {
    untilYear = year + 1
  }
  const untilDay = addCalendarDays(
    { year: untilYear, month: range.end.month + 1, day: range.end.day },
    0,
  )
  const until = new Date(
    zonedLocalToUtcMs(untilDay, 23, 59, 59, TIBIA_GAME_TIMEZONE) + 999,
  )
  return { from, until }
}

function isDurationOnly(time: string): boolean {
  return /^\d+\s*hr\+?$/i.test(time.trim()) || /^~\s*\d/i.test(time.trim())
}

function parseSeasonalRanges(time: string): Array<{ start: { month: number; day: number }; end: { month: number; day: number } }> {
  const cleaned = stripWikiNoise(time)
  if (!cleaned || isDurationOnly(cleaned)) return []

  const parts = cleaned.split(/\s+and\s+/i).map((p) => p.trim()).filter(Boolean)
  const ranges: Array<{ start: { month: number; day: number }; end: { month: number; day: number } }> = []
  for (const part of parts) {
    const r = parseDateRangePart(part)
    if (r) ranges.push(r)
  }
  return ranges
}

function activeWindowForRanges(
  ranges: Array<{ start: { month: number; day: number }; end: { month: number; day: number } }>,
  now: Date,
): QuestSeasonality {
  if (ranges.length === 0) {
    return { activeNow: true, availableFrom: null, availableUntil: null, unparsed: true }
  }

  const berlinParts = zonedDateParts(now, TIBIA_GAME_TIMEZONE)
  const year = berlinParts.year
  const candidates: Array<{ from: Date; until: Date }> = []
  for (const range of ranges) {
    candidates.push(rangeBoundsForYear(range, year - 1))
    candidates.push(rangeBoundsForYear(range, year))
    candidates.push(rangeBoundsForYear(range, year + 1))
  }

  const t = now.getTime()
  for (const w of candidates) {
    if (t >= w.from.getTime() && t <= w.until.getTime()) {
      return { activeNow: true, availableFrom: null, availableUntil: w.until, unparsed: false }
    }
  }

  let nextStart: Date | null = null
  for (const w of candidates) {
    if (w.from.getTime() > t && (nextStart == null || w.from.getTime() < nextStart.getTime())) {
      nextStart = w.from
    }
  }

  return {
    activeNow: false,
    availableFrom: nextStart,
    availableUntil: null,
    unparsed: false,
  }
}

/** Whether a quest with TibiaWiki `time` is active on `now` (defaults to current UTC date). */
export function questSeasonality(
  quest: Pick<QuestCatalogEntry, 'time' | 'type'>,
  now: Date = new Date(),
): QuestSeasonality {
  const time = quest.time?.trim()
  if (!time) {
    return { activeNow: true, availableFrom: null, availableUntil: null, unparsed: false }
  }

  if (isDurationOnly(time)) {
    return { activeNow: true, availableFrom: null, availableUntil: null, unparsed: false }
  }

  const type = quest.type?.trim().toLowerCase()
  if (type && type !== 'event' && type !== 'task') {
    return { activeNow: true, availableFrom: null, availableUntil: null, unparsed: false }
  }

  const ranges = parseSeasonalRanges(time)
  if (ranges.length === 0) {
    return { activeNow: true, availableFrom: null, availableUntil: null, unparsed: true }
  }

  return activeWindowForRanges(ranges, now)
}

export function toIsoDateOnly(d: Date | null | undefined): string | null {
  if (!d) return null
  const parts = zonedDateParts(d, TIBIA_GAME_TIMEZONE)
  const mm = String(parts.month).padStart(2, '0')
  const dd = String(parts.day).padStart(2, '0')
  return `${parts.year}-${mm}-${dd}`
}
