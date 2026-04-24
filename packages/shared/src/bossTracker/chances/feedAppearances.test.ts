import { describe, expect, it } from 'bun:test'
import { trackedBossTokens } from '../trackedBosses'
import {
  createEmptyBossAppearanceState,
  feedBossAppearanceState,
  normalizeBossKillsForTracked,
} from './feedAppearances'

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
})
