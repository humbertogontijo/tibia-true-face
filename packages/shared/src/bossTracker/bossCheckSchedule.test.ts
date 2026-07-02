import { describe, expect, it } from 'bun:test'
import {
  BOSS_CHECK_DEFINITIONS,
  BOSS_CHECK_LIST_TIMEZONE,
  bossCheckListHorizonMs,
  bossCheckSpriteNames,
  formatServerBootTime,
  listBossCheckOccurrences,
  listNextBossChecks,
  nextBossCheckAtMs,
  parseServerBootTime,
  serverBootAnchorMs,
} from './bossCheckSchedule'
import { TIBIA_GAME_TIMEZONE, zonedDateParts, zonedLocalToUtcMs } from '../tibiaTimeZone'

describe('parseServerBootTime', () => {
  it('parses HH:MM with zero seconds', () => {
    expect(parseServerBootTime('10:30')).toEqual({ hour: 10, minute: 30, second: 0 })
  })

  it('parses HH:MM:SS', () => {
    expect(parseServerBootTime('08:00:15')).toEqual({ hour: 8, minute: 0, second: 15 })
  })

  it('rejects invalid values', () => {
    expect(parseServerBootTime('25:00')).toBeNull()
    expect(parseServerBootTime('10:61')).toBeNull()
  })
})

describe('nextBossCheckAtMs', () => {
  it('returns first check before it happens', () => {
    const boot = Date.UTC(2026, 0, 1, 10, 0, 0)
    const next = nextBossCheckAtMs(
      boot,
      { startOffsetMinutes: 10, intervalMinutes: 15 },
      Date.UTC(2026, 0, 1, 10, 5, 0),
    )
    expect(next).toBe(Date.UTC(2026, 0, 1, 10, 10, 0))
  })

  it('advances by interval after first check', () => {
    const boot = Date.UTC(2026, 0, 1, 10, 0, 0)
    const next = nextBossCheckAtMs(
      boot,
      { startOffsetMinutes: 0, intervalMinutes: 10 },
      Date.UTC(2026, 0, 1, 10, 21, 0),
    )
    expect(next).toBe(Date.UTC(2026, 0, 1, 10, 30, 0))
  })
})

describe('listNextBossChecks', () => {
  it('omits quest-gated bosses when slug inactive', () => {
    const now = new Date(Date.UTC(2026, 2, 1, 12, 0, 0))
    const boot = { hour: 10, minute: 0, second: 0 }
    const all = listNextBossChecks(boot, { now, activeQuestSlugs: new Set(['bewitched']) })
    const none = listNextBossChecks(boot, { now, activeQuestSlugs: new Set() })
    expect(all.some((c) => c.def.id === 'banelord')).toBe(true)
    expect(none.some((c) => c.def.id === 'banelord')).toBe(false)
  })

  it('includes upcoming checks until horizon', () => {
    const now = new Date(Date.UTC(2026, 0, 1, 10, 0, 0))
    const boot = { hour: 10, minute: 0, second: 0 }
    const horizonMs = Date.UTC(2026, 0, 1, 12, 0, 0)
    const checks = listNextBossChecks(boot, {
      now,
      horizonMs,
      activeQuestSlugs: new Set(),
    })
    const hive = checks.find((c) => c.def.id === 'hive')
    expect(hive?.upcomingAtMs).toEqual([
      Date.UTC(2026, 0, 1, 10, 0, 0),
      Date.UTC(2026, 0, 1, 10, 15, 0),
      Date.UTC(2026, 0, 1, 10, 30, 0),
      Date.UTC(2026, 0, 1, 10, 45, 0),
      Date.UTC(2026, 0, 1, 11, 0, 0),
      Date.UTC(2026, 0, 1, 11, 15, 0),
      Date.UTC(2026, 0, 1, 11, 30, 0),
      Date.UTC(2026, 0, 1, 11, 45, 0),
      Date.UTC(2026, 0, 1, 12, 0, 0),
    ])
  })
})

describe('listBossCheckOccurrences', () => {
  it('lists recurring checks until cutoff', () => {
    const boot = Date.UTC(2026, 0, 1, 10, 0, 0)
    const out = listBossCheckOccurrences(
      boot,
      { startOffsetMinutes: 0, intervalMinutes: 10 },
      Date.UTC(2026, 0, 1, 10, 5, 0),
      Date.UTC(2026, 0, 1, 10, 35, 0),
    )
    expect(out).toEqual([
      Date.UTC(2026, 0, 1, 10, 10, 0),
      Date.UTC(2026, 0, 1, 10, 20, 0),
      Date.UTC(2026, 0, 1, 10, 30, 0),
    ])
  })
})

describe('bossCheckListHorizonMs', () => {
  it('returns tomorrow 10:00 in Europe/Berlin', () => {
    const now = new Date('2026-07-01T12:00:00+02:00')
    const horizon = bossCheckListHorizonMs(now)
    const label = new Intl.DateTimeFormat('en-GB', {
      timeZone: BOSS_CHECK_LIST_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date(horizon))
    expect(label).toBe('02/07/2026, 10:00')
  })
})

describe('bossCheckSpriteNames', () => {
  it('falls back to display name', () => {
    expect(bossCheckSpriteNames({ id: 'x', name: 'Albino Dragon', startOffsetMinutes: 0, intervalMinutes: 1 })).toEqual([
      'Albino Dragon',
    ])
  })

  it('returns hive rotation sprites', () => {
    const hive = BOSS_CHECK_DEFINITIONS.find((d) => d.id === 'hive')
    expect(hive).toBeDefined()
    expect(bossCheckSpriteNames(hive!)).toEqual([
      'Chopper',
      'Shadowstalker',
      'Mindmasher',
      'Rotspit',
      'Maw',
      'Fleshslicer',
    ])
  })
})

describe('formatServerBootTime', () => {
  it('zero-pads components', () => {
    expect(formatServerBootTime({ hour: 8, minute: 5, second: 0 })).toBe('08:05:00')
  })
})

describe('serverBootAnchorMs', () => {
  it('uses today when boot time already passed (Berlin)', () => {
    const now = new Date(
      zonedLocalToUtcMs({ year: 2026, month: 1, day: 15 }, 14, 0, 0, TIBIA_GAME_TIMEZONE),
    )
    const anchor = serverBootAnchorMs({ hour: 10, minute: 0, second: 0 }, now)
    const parts = zonedDateParts(new Date(anchor), TIBIA_GAME_TIMEZONE)
    expect(parts.day).toBe(15)
    expect(
      zonedLocalToUtcMs(parts, 10, 0, 0, TIBIA_GAME_TIMEZONE),
    ).toBe(anchor)
  })

  it('uses yesterday when boot time is still ahead today (Berlin)', () => {
    const now = new Date(
      zonedLocalToUtcMs({ year: 2026, month: 1, day: 15 }, 8, 0, 0, TIBIA_GAME_TIMEZONE),
    )
    const anchor = serverBootAnchorMs({ hour: 10, minute: 0, second: 0 }, now)
    expect(zonedDateParts(new Date(anchor), TIBIA_GAME_TIMEZONE).day).toBe(14)
  })
})
