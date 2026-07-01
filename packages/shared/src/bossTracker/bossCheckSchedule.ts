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

/** Tibia server-save wall clock (10:00 CET/CEST) for listing upcoming checks. */
export const BOSS_CHECK_LIST_TIMEZONE = 'Europe/Berlin' as const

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

/** Most recent local server-boot instant on or before `now`. */
export function serverBootAnchorMs(
  bootTime: ServerBootTime,
  now: Date = new Date(),
): number {
  const anchor = new Date(now)
  anchor.setHours(bootTime.hour, bootTime.minute, bootTime.second, 0)
  if (anchor.getTime() > now.getTime()) {
    anchor.setDate(anchor.getDate() - 1)
  }
  return anchor.getTime()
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

type ZonedDateParts = {
  year: number
  month: number
  day: number
}

function zonedDateParts(d: Date, timeZone: string): ZonedDateParts {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(d)
  const read = (type: string) => Number(parts.find((p) => p.type === type)?.value)
  return { year: read('year'), month: read('month'), day: read('day') }
}

function addCalendarDays(parts: ZonedDateParts, days: number): ZonedDateParts {
  const dt = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + days))
  return {
    year: dt.getUTCFullYear(),
    month: dt.getUTCMonth() + 1,
    day: dt.getUTCDate(),
  }
}

function zonedLocalToUtcMs(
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
  } = {},
): BossCheckNext[] {
  const now = options.now ?? new Date()
  const nowMs = now.getTime()
  const anchor = serverBootAnchorMs(bootTime, now)
  const activeQuestSlugs = options.activeQuestSlugs ?? new Set<string>()
  const horizonMs = options.horizonMs ?? bossCheckListHorizonMs(now)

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
