import { describe, expect, it } from 'bun:test'
import {
  firstServerSaveUtcMsOnOrAfter,
  isBazaarAuctionHistorical,
  nextBossChancesFetchUtcMs,
  nextKillStatisticsReleaseUtcMs,
  TIBIA_BOSS_CHANCES_FETCH_DELAY_AFTER_SERVER_SAVE_MS,
  TIBIA_KILL_STATISTICS_DELAY_AFTER_SERVER_SAVE_MS,
} from './tibiaDailySchedule'

describe('firstServerSaveUtcMsOnOrAfter', () => {
  it('returns same-day 08:00 UTC when auction ends before that', () => {
    const end = Date.UTC(2026, 3, 24, 7, 0, 0, 0)
    expect(firstServerSaveUtcMsOnOrAfter(end)).toBe(Date.UTC(2026, 3, 24, 8, 0, 0, 0))
  })

  it('returns next-day 08:00 UTC when auction ends after that day’s save', () => {
    const end = Date.UTC(2026, 3, 24, 9, 0, 0, 0)
    expect(firstServerSaveUtcMsOnOrAfter(end)).toBe(Date.UTC(2026, 3, 25, 8, 0, 0, 0))
  })
})

describe('isBazaarAuctionHistorical', () => {
  it('is false until strictly after first server save on or after end', () => {
    const end = Date.UTC(2026, 3, 24, 9, 0, 0, 0)
    const firstSs = Date.UTC(2026, 3, 25, 8, 0, 0, 0)
    expect(isBazaarAuctionHistorical(end, firstSs - 1)).toBe(false)
    expect(isBazaarAuctionHistorical(end, firstSs)).toBe(false)
    expect(isBazaarAuctionHistorical(end, firstSs + 1)).toBe(true)
  })
})

describe('kill stats + boss fetch schedule (offset from server save)', () => {
  it('boss fetch is 15 minutes after kill-stats offset', () => {
    expect(TIBIA_BOSS_CHANCES_FETCH_DELAY_AFTER_SERVER_SAVE_MS - TIBIA_KILL_STATISTICS_DELAY_AFTER_SERVER_SAVE_MS).toBe(
      15 * 60 * 1000,
    )
  })

  it('returns next release after fromMs', () => {
    const from = Date.UTC(2026, 3, 24, 1, 0, 0, 0)
    const nextKill = nextKillStatisticsReleaseUtcMs(from)
    expect(nextKill > from).toBe(true)
    const nextBoss = nextBossChancesFetchUtcMs(from)
    expect(nextBoss > from).toBe(true)
    expect(nextBoss - nextKill).toBe(15 * 60 * 1000)
  })
})
