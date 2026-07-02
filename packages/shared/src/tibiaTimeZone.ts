/**
 * Tibia game clock helpers — daily server save is 10:00 Europe/Berlin (CET/CEST).
 */

export const TIBIA_GAME_TIMEZONE = 'Europe/Berlin' as const

/** Server save wall-clock hour in {@link TIBIA_GAME_TIMEZONE}. */
export const TIBIA_SERVER_SAVE_LOCAL_HOUR = 10

const HOUR_MS = 60 * 60 * 1000

export type ZonedDateParts = {
  year: number
  month: number
  day: number
}

export function zonedDateParts(d: Date, timeZone: string): ZonedDateParts {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(d)
  const read = (type: string) => Number(parts.find((p) => p.type === type)?.value)
  return { year: read('year'), month: read('month'), day: read('day') }
}

export function addCalendarDays(parts: ZonedDateParts, days: number): ZonedDateParts {
  const dt = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + days))
  return {
    year: dt.getUTCFullYear(),
    month: dt.getUTCMonth() + 1,
    day: dt.getUTCDate(),
  }
}

/** Convert a wall-clock instant in `timeZone` to UTC ms. */
export function zonedLocalToUtcMs(
  date: ZonedDateParts,
  hour: number,
  minute: number,
  second: number,
  timeZone: string,
): number {
  let utcMs = Date.UTC(date.year, date.month - 1, date.day, hour, minute, second)
  for (let i = 0; i < 4; i++) {
    const zoned = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
      hour12: false,
    }).formatToParts(new Date(utcMs))
    const read = (type: string) => Number(zoned.find((p) => p.type === type)?.value)
    const asUtc = Date.UTC(
      read('year'),
      read('month') - 1,
      read('day'),
      read('hour') % 24,
      read('minute'),
      read('second'),
    )
    const target = Date.UTC(date.year, date.month - 1, date.day, hour, minute, second)
    utcMs += target - asUtc
  }
  return utcMs
}

/** Daily server save instant (10:00 Berlin) on the Berlin calendar day of `instantMs`. */
export function serverSaveInstantOnBerlinDay(instantMs: number): number {
  const parts = zonedDateParts(new Date(instantMs), TIBIA_GAME_TIMEZONE)
  return zonedLocalToUtcMs(
    parts,
    TIBIA_SERVER_SAVE_LOCAL_HOUR,
    0,
    0,
    TIBIA_GAME_TIMEZONE,
  )
}

/** Most recent server save (10:00 Berlin) on or before `fromMs`. */
export function mostRecentServerSaveMs(fromMs: number = Date.now()): number {
  const todaySave = serverSaveInstantOnBerlinDay(fromMs)
  if (todaySave <= fromMs) return todaySave
  const parts = zonedDateParts(new Date(fromMs), TIBIA_GAME_TIMEZONE)
  const yesterday = addCalendarDays(parts, -1)
  return zonedLocalToUtcMs(
    yesterday,
    TIBIA_SERVER_SAVE_LOCAL_HOUR,
    0,
    0,
    TIBIA_GAME_TIMEZONE,
  )
}

/** Next server save strictly after `fromMs`. */
export function nextServerSaveMs(fromMs: number = Date.now()): number {
  const recent = mostRecentServerSaveMs(fromMs)
  if (recent > fromMs) return recent
  const parts = zonedDateParts(new Date(recent), TIBIA_GAME_TIMEZONE)
  const tomorrow = addCalendarDays(parts, 1)
  return zonedLocalToUtcMs(
    tomorrow,
    TIBIA_SERVER_SAVE_LOCAL_HOUR,
    0,
    0,
    TIBIA_GAME_TIMEZONE,
  )
}

/** Midnight Berlin on the Tibia server-save-relative calendar day containing `at`. */
export function getDateRelativeToSS(at: Date = new Date()): Date {
  const t = at.getTime()
  const parts = zonedDateParts(at, TIBIA_GAME_TIMEZONE)
  const todaySaveMs = zonedLocalToUtcMs(
    parts,
    TIBIA_SERVER_SAVE_LOCAL_HOUR,
    0,
    0,
    TIBIA_GAME_TIMEZONE,
  )
  const dayParts = t < todaySaveMs ? addCalendarDays(parts, -1) : parts
  return new Date(zonedLocalToUtcMs(dayParts, 0, 0, 0, TIBIA_GAME_TIMEZONE))
}

/** ms timestamp at Berlin midnight of the SS-relative calendar day. */
export function serverSaveDayTimestampMs(at: Date = new Date()): number {
  return getDateRelativeToSS(at).getTime()
}

/**
 * @deprecated Use {@link mostRecentServerSaveMs} / Berlin helpers. Approximate UTC hour in CEST only.
 */
export const TIBIA_SERVER_SAVE_UTC_HOUR = 8

/** True when Berlin local hour equals server-save hour (10:00 window hour). */
export function isBerlinServerSaveHour(nowMs: number = Date.now()): boolean {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: TIBIA_GAME_TIMEZONE,
    hour: 'numeric',
    hour12: false,
  }).formatToParts(new Date(nowMs))
  const hour = Number(parts.find((p) => p.type === 'hour')?.value) % 24
  return hour === TIBIA_SERVER_SAVE_LOCAL_HOUR
}

/** Iterate server-save instants around `fromMs` (±3 days). */
export function serverSaveInstantsNear(fromMs: number): number[] {
  const out: number[] = []
  const start = new Date(fromMs)
  start.setUTCDate(start.getUTCDate() - 1)
  for (let d = 0; d < 6; d++) {
    const cur = new Date(start)
    cur.setUTCDate(start.getUTCDate() + d)
    const parts = zonedDateParts(cur, TIBIA_GAME_TIMEZONE)
    out.push(
      zonedLocalToUtcMs(
        parts,
        TIBIA_SERVER_SAVE_LOCAL_HOUR,
        0,
        0,
        TIBIA_GAME_TIMEZONE,
      ),
    )
  }
  return out
}

/** First event at `offsetFromServerSaveMs` after `fromMs`. */
export function nextEventAfterServerSave(
  fromMs: number,
  offsetFromServerSaveMs: number,
): number {
  const candidates = serverSaveInstantsNear(fromMs)
    .map((ss) => ss + offsetFromServerSaveMs)
    .filter((t) => t > fromMs)
  if (candidates.length === 0) {
    return fromMs + 24 * HOUR_MS
  }
  return Math.min(...candidates)
}
