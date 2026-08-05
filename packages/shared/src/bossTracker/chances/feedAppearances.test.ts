import { describe, expect, it } from 'bun:test'
import { trackedBossTokens, type BossToken } from '../trackedBosses'
import {
  createEmptyBossAppearanceState,
  feedBossAppearanceState,
  killStatRaceNamesForToken,
  normalizeBossKillsForTracked,
  trackedBossTokensWithKillStatAliases,
  withLastKillStatsDateYmd,
} from './feedAppearances'

/** Every token where Tibia kill-stat race ≠ UI name (plurals, Latin, etc.). */
const EXPECTED_KILL_STAT_ALIASES: ReadonlyArray<readonly [BossToken, string]> = [
  ['albino dragons', 'Albino Dragon'],
  ['crustaceae giganticae', 'Crustacea Gigantica'],
  ['draptors', 'Draptor'],
  ['midnight panthers', 'Midnight Panther'],
  ['undead cavebears', 'Undead Cavebear'],
  ['yetis', 'Yeti'],
]

describe('feedBossAppearanceState', () => {
  it('does not append when hash unchanged', () => {
    const empty = createEmptyBossAppearanceState('Antica')
    const raw: Record<string, { playersKilled: number; killedByPlayers: number }> = {
      Ferumbras: { playersKilled: 1, killedByPlayers: 0 },
    }
    const first = feedBossAppearanceState(empty, raw)
    expect(first.didUpdate).toBe(true)
    const second = feedBossAppearanceState(first.next, raw)
    expect(second.didUpdate).toBe(false)
  })

  it('normalizes tokens for every tracked boss', () => {
    const n = normalizeBossKillsForTracked({})
    expect(Object.keys(n).length).toBe(
      Object.keys(trackedBossTokens).length,
    )
  })

  it('lists every race≠display alias (plurals / Latin)', () => {
    const got = trackedBossTokensWithKillStatAliases().sort()
    const expected = EXPECTED_KILL_STAT_ALIASES.map(([t]) => t).sort()
    expect(got).toEqual(expected)
    for (const [token, display] of EXPECTED_KILL_STAT_ALIASES) {
      expect(trackedBossTokens[token]).toBe(display)
      expect(killStatRaceNamesForToken(token)).toEqual([token, display])
    }
  })

  it('matches kills under race token for every alias boss', () => {
    const raw: Record<
      string,
      { playersKilled: number; killedByPlayers: number }
    > = {}
    for (const [i, [token]] of EXPECTED_KILL_STAT_ALIASES.entries()) {
      raw[token] = { playersKilled: 0, killedByPlayers: i + 1 }
    }
    const n = normalizeBossKillsForTracked(raw)
    for (const [i, [token]] of EXPECTED_KILL_STAT_ALIASES.entries()) {
      expect(n[token]).toEqual({
        playersKilled: 0,
        killedByPlayers: i + 1,
      })
    }
  })

  it('also matches kills under display name for alias bosses', () => {
    const raw: Record<
      string,
      { playersKilled: number; killedByPlayers: number }
    > = {}
    for (const [i, [, display]] of EXPECTED_KILL_STAT_ALIASES.entries()) {
      raw[display] = { playersKilled: 0, killedByPlayers: 10 + i }
    }
    const n = normalizeBossKillsForTracked(raw)
    for (const [i, [token]] of EXPECTED_KILL_STAT_ALIASES.entries()) {
      expect(n[token].killedByPlayers).toBe(10 + i)
    }
  })

  it('records appearances for pluralized race tokens', () => {
    const empty = createEmptyBossAppearanceState('Antica')
    const { next, didUpdate } = feedBossAppearanceState(empty, {
      draptors: { playersKilled: 0, killedByPlayers: 2 },
      'midnight panthers': { playersKilled: 0, killedByPlayers: 1 },
      yetis: { playersKilled: 0, killedByPlayers: 1 },
    })
    expect(didUpdate).toBe(true)
    expect(next.bosses.draptors.appearences.length).toBe(1)
    expect(next.bosses['midnight panthers'].appearences.length).toBe(1)
    expect(next.bosses.yetis.appearences.length).toBe(1)
    expect(next.bosses.draptors.name).toBe('Draptor')
    expect(next.bosses['midnight panthers'].name).toBe('Midnight Panther')
    expect(next.bosses.yetis.name).toBe('Yeti')
  })

  it('sets lastKillStatsDateYmd watermark', () => {
    const empty = createEmptyBossAppearanceState('Antica')
    const next = withLastKillStatsDateYmd(empty, '2026-07-30')
    expect(next.lastKillStatsDateYmd).toBe('2026-07-30')
    expect(withLastKillStatsDateYmd(next, '2026-07-30')).toBe(next)
  })
})
