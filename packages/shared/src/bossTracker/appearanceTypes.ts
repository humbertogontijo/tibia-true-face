import type { BossToken } from './trackedBosses'

export type BossAppearanceEntry = {
  name: string
  appearences: number[]
}

/**
 * Per-world history derived from kill statistics (exevo on-disk `BossStatistics` shape).
 * Keys in `bosses` are {@link BossToken} strings.
 */
export type BossAppearanceState = {
  server: string
  latest: { hash: string; timestamp: number }
  bosses: Record<string, BossAppearanceEntry>
}

export type TrackedKillCounts = {
  playersKilled: number
  killedByPlayers: number
}
