import { describe, expect, it } from 'bun:test'
import {
  firstServerSaveUtcMsOnOrAfter,
  isBazaarAuctionHistorical,
  isBossChancesFetchDue,
  nextBossChancesFetchUtcMs,
  nextKillStatisticsReleaseUtcMs,
  TIBIA_BOSS_CHANCES_FETCH_DELAY_AFTER_SERVER_SAVE_MS,
  TIBIA_KILL_STATISTICS_DELAY_AFTER_SERVER_SAVE_MS,
  TIBIAMAPS_KILL_STATS_PUBLISH_DELAY_AFTER_SERVER_SAVE_MS,
} from './tibiaDailySchedule'
import {
  mostRecentServerSaveMs,
  TIBIA_GAME_TIMEZONE,
  zonedLocalToUtcMs,
} from './tibiaTimeZone'

describe('firstServerSaveUtcMsOnOrAfter', () => {
  it('returns same-day 10:00 Berlin when auction ends before that (CEST)', () => {
    const end = Date.UTC(2026, 3, 24, 7, 0, 0, 0)
    expect(firstServerSaveUtcMsOnOrAfter(end)).toBe(
      zonedLocalToUtcMs({ year: 2026, month: 4, day: 24 }, 10, 0, 0, TIBIA_GAME_TIMEZONE),
    )
  })

  it('returns next-day 10:00 Berlin when auction ends after that day’s save', () => {
    const end = Date.UTC(2026, 3, 24, 9, 0, 0, 0)
    expect(firstServerSaveUtcMsOnOrAfter(end)).toBe(
      zonedLocalToUtcMs({ year: 2026, month: 4, day: 25 }, 10, 0, 0, TIBIA_GAME_TIMEZONE),
    )
  })

  it('uses 09:00 UTC during CET (winter)', () => {
    const end = Date.UTC(2026, 0, 15, 8, 30, 0, 0)
    expect(firstServerSaveUtcMsOnOrAfter(end)).toBe(Date.UTC(2026, 0, 15, 9, 0, 0, 0))
  })
})

describe('mostRecentServerSaveMs', () => {
  it('returns today 10:00 Berlin when after save', () => {
    const afterSave = zonedLocalToUtcMs({ year: 2026, month: 7, day: 1 }, 11, 0, 0, TIBIA_GAME_TIMEZONE)
    const save = zonedLocalToUtcMs({ year: 2026, month: 7, day: 1 }, 10, 0, 0, TIBIA_GAME_TIMEZONE)
    expect(mostRecentServerSaveMs(afterSave)).toBe(save)
  })
})

describe('isBazaarAuctionHistorical', () => {
  it('is false at or before auction end, true strictly after end (wall clock)', () => {
    const end = Date.UTC(2026, 3, 24, 9, 0, 0, 0)
    expect(isBazaarAuctionHistorical(end, end - 1)).toBe(false)
    expect(isBazaarAuctionHistorical(end, end)).toBe(false)
    expect(isBazaarAuctionHistorical(end, end + 1)).toBe(true)
  })
})

describe('kill stats + boss fetch schedule (offset from server save)', () => {
  it('boss fetch is 30 minutes after tibiamaps publish offset', () => {
    expect(TIBIA_BOSS_CHANCES_FETCH_DELAY_AFTER_SERVER_SAVE_MS - TIBIAMAPS_KILL_STATS_PUBLISH_DELAY_AFTER_SERVER_SAVE_MS).toBe(
      30 * 60 * 1000,
    )
  })

  it('returns next release after fromMs', () => {
    const from = Date.UTC(2026, 3, 24, 1, 0, 0, 0)
    const nextKill = nextKillStatisticsReleaseUtcMs(from)
    expect(nextKill > from).toBe(true)
    const nextBoss = nextBossChancesFetchUtcMs(from)
    expect(nextBoss > from).toBe(true)
    expect(nextBoss - nextKill).toBe(
      TIBIA_BOSS_CHANCES_FETCH_DELAY_AFTER_SERVER_SAVE_MS - TIBIA_KILL_STATISTICS_DELAY_AFTER_SERVER_SAVE_MS,
    )
  })

  it('isBossChancesFetchDue is true within grace after scheduled fetch (CEST)', () => {
    const save = zonedLocalToUtcMs({ year: 2026, month: 7, day: 1 }, 10, 0, 0, TIBIA_GAME_TIMEZONE)
    const fetchAt = save + TIBIA_BOSS_CHANCES_FETCH_DELAY_AFTER_SERVER_SAVE_MS
    expect(isBossChancesFetchDue(fetchAt + 5 * 60_000)).toBe(true)
    expect(isBossChancesFetchDue(fetchAt - 2 * 60 * 60_000)).toBe(false)
  })
})
