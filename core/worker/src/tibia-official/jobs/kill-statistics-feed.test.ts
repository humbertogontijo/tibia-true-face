import { describe, expect, it } from 'bun:test'
import { createEmptyBossAppearanceState } from '@tibia-true-face/shared'
import { resolveKillStatsFetchFromYmd } from './kill-statistics-feed'

describe('resolveKillStatsFetchFromYmd', () => {
  it('uses day after lastKillStatsDateYmd when set', () => {
    const state = {
      ...createEmptyBossAppearanceState('Antica'),
      lastKillStatsDateYmd: '2026-07-30',
    }
    expect(resolveKillStatsFetchFromYmd(state, '2022-08-23')).toBe('2026-07-31')
  })

  it('falls back to start when empty', () => {
    const state = createEmptyBossAppearanceState('Antica')
    expect(resolveKillStatsFetchFromYmd(state, '2022-08-23')).toBe('2022-08-23')
  })

  it('derives from latest.timestamp for legacy rows', () => {
    // 2026-07-30 12:00 Berlin ≈ 2026-07-30T10:00:00.000Z (CEST)
    const state = {
      ...createEmptyBossAppearanceState('Antica'),
      latest: { hash: 'abc', timestamp: Date.UTC(2026, 6, 30, 10, 0, 0) },
    }
    expect(resolveKillStatsFetchFromYmd(state, '2022-08-23')).toBe('2026-07-31')
  })
})
