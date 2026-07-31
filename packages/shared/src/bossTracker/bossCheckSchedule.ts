export type ServerBootTime = {
  hour: number
  minute: number
  second: number
}

export type BossCheckDefinition = {
  id: string
  name: string
  /** Minutes after server boot until the first check. */
  startOffsetMinutes: number
  /** Minutes between repeated checks. */
  intervalMinutes: number
  /** When set, the boss is only listed while this quest slug is seasonally active. */
  requiresQuestSlug?: string
  /** Boss gif names under `/sprites/bosses/`; cycles when multiple. */
  spriteNames?: readonly string[]
}

import {
  addCalendarDays,
  TIBIA_GAME_TIMEZONE,
  zonedDateParts,
  zonedLocalToUtcMs,
} from '../tibiaTimeZone'

/** Tibia server-save wall clock (10:00 CET/CEST) for listing upcoming checks. */
export const BOSS_CHECK_LIST_TIMEZONE = TIBIA_GAME_TIMEZONE

export const BOSS_CHECK_DEFINITIONS: readonly BossCheckDefinition[] = [
  {
    id: 'mystic-jaguar',
    name: 'Mystic Jaguar',
    startOffsetMinutes: 10,
    intervalMinutes: 15,
  },
  {
    id: 'hive',
    name: 'Hive',
    startOffsetMinutes: 0,
    intervalMinutes: 15,
    spriteNames: [
      'Chopper',
      'Shadowstalker',
      'Mindmasher',
      'Rotspit',
      'Maw',
      'Fleshslicer',
    ],
  },
  {
    id: 'mawhawk',
    name: 'Mawhawk',
    startOffsetMinutes: 0,
    intervalMinutes: 10,
  },
  {
    id: 'albino-dragon',
    name: 'Albino Dragon',
    startOffsetMinutes: 10,
    intervalMinutes: 30,
  },
  {
    id: 'banelord',
    name: 'Bane Lord',
    startOffsetMinutes: 0,
    intervalMinutes: 25,
    requiresQuestSlug: 'bewitched',
  },
] as const

export function bossCheckSpriteNames(def: BossCheckDefinition): readonly string[] {
  return def.spriteNames ?? [def.name]
}

const TIME_RE = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/

/** Parse `HH:MM` or `HH:MM:SS` (seconds default to 0). */
export function parseServerBootTime(raw: string): ServerBootTime | null {
  const m = raw.trim().match(TIME_RE)
  if (!m) return null
  const hour = Number(m[1])
  const minute = Number(m[2])
  const second = m[3] != null ? Number(m[3]) : 0
  if (
    !Number.isInteger(hour) ||
    hour < 0 ||
    hour > 23 ||
    !Number.isInteger(minute) ||
    minute < 0 ||
    minute > 59 ||
    !Number.isInteger(second) ||
    second < 0 ||
    second > 59
  ) {
    return null
  }
  return { hour, minute, second }
}

export function formatServerBootTime(t: ServerBootTime): string {
  const hh = String(t.hour).padStart(2, '0')
  const mm = String(t.minute).padStart(2, '0')
  const ss = String(t.second).padStart(2, '0')
  return `${hh}:${mm}:${ss}`
}

/**
 * Most recent server-boot instant on or before `now` in `timeZone` wall clock.
 * Defaults to {@link BOSS_CHECK_LIST_TIMEZONE}; web should pass the browser zone.
 */
export function serverBootAnchorMs(
  bootTime: ServerBootTime,
  now: Date = new Date(),
  timeZone: string = BOSS_CHECK_LIST_TIMEZONE,
): number {
  const parts = zonedDateParts(now, timeZone)
  let utcMs = zonedLocalToUtcMs(
    parts,
    bootTime.hour,
    bootTime.minute,
    bootTime.second,
    timeZone,
  )
  if (utcMs > now.getTime()) {
    const yesterday = addCalendarDays(parts, -1)
    utcMs = zonedLocalToUtcMs(
      yesterday,
      bootTime.hour,
      bootTime.minute,
      bootTime.second,
      timeZone,
    )
  }
  return utcMs
}

export function nextBossCheckAtMs(
  bootAnchorMs: number,
  def: Pick<BossCheckDefinition, 'startOffsetMinutes' | 'intervalMinutes'>,
  nowMs: number = Date.now(),
): number {
  const firstCheckMs =
    bootAnchorMs + def.startOffsetMinutes * 60_000
  const intervalMs = def.intervalMinutes * 60_000

  if (nowMs <= firstCheckMs) {
    return firstCheckMs
  }

  const elapsed = nowMs - firstCheckMs
  const periods = Math.ceil(elapsed / intervalMs)
  return firstCheckMs + periods * intervalMs
}

/** Tomorrow 10:00 in {@link BOSS_CHECK_LIST_TIMEZONE} (10:00 CEST / CET). */
export function bossCheckListHorizonMs(
  now: Date = new Date(),
  timeZone: string = BOSS_CHECK_LIST_TIMEZONE,
): number {
  const tomorrow = addCalendarDays(zonedDateParts(now, timeZone), 1)
  return zonedLocalToUtcMs(tomorrow, 10, 0, 0, timeZone)
}

export function listBossCheckOccurrences(
  bootAnchorMs: number,
  def: Pick<BossCheckDefinition, 'startOffsetMinutes' | 'intervalMinutes'>,
  nowMs: number,
  untilMs: number,
): number[] {
  const intervalMs = def.intervalMinutes * 60_000
  if (untilMs < bootAnchorMs + def.startOffsetMinutes * 60_000) {
    return []
  }

  const out: number[] = []
  let t = nextBossCheckAtMs(bootAnchorMs, def, nowMs)
  while (t <= untilMs) {
    out.push(t)
    t += intervalMs
  }
  return out
}

export type BossCheckNext = {
  def: BossCheckDefinition
  nextAtMs: number
  msUntil: number
  upcomingAtMs: number[]
  horizonMs: number
}

export function listNextBossChecks(
  bootTime: ServerBootTime,
  options: {
    now?: Date
    activeQuestSlugs?: ReadonlySet<string>
    horizonMs?: number
    /** Wall-clock zone for boot/horizon; web should use the browser timezone. */
    timeZone?: string
  } = {},
): BossCheckNext[] {
  const now = options.now ?? new Date()
  const nowMs = now.getTime()
  const timeZone = options.timeZone ?? BOSS_CHECK_LIST_TIMEZONE
  const anchor = serverBootAnchorMs(bootTime, now, timeZone)
  const activeQuestSlugs = options.activeQuestSlugs ?? new Set<string>()
  const horizonMs = options.horizonMs ?? bossCheckListHorizonMs(now, timeZone)

  return BOSS_CHECK_DEFINITIONS.filter((def) => {
    if (!def.requiresQuestSlug) return true
    return activeQuestSlugs.has(def.requiresQuestSlug)
  }).map((def) => {
    const upcomingAtMs = listBossCheckOccurrences(anchor, def, nowMs, horizonMs)
    const nextAtMs = upcomingAtMs[0] ?? nextBossCheckAtMs(anchor, def, nowMs)
    return {
      def,
      nextAtMs,
      msUntil: Math.max(0, nextAtMs - nowMs),
      upcomingAtMs,
      horizonMs,
    }
  }).sort((a, b) => a.nextAtMs - b.nextAtMs)
}
