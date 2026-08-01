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
  /**
   * Last tibiamaps kill-stats calendar day (YYYY-MM-DD) successfully processed
   * for this world, inclusive. Used as a fetch watermark so jobs only pull
   * newer day files. Optional for rows written before this field existed.
   */
  lastKillStatsDateYmd?: string
  bosses: Record<string, BossAppearanceEntry>
}

export type TrackedKillCounts = {
  playersKilled: number
  killedByPlayers: number
}
