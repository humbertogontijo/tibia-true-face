/**
 * Tibiamaps / boss-chances jobs. elephantmq queue name **`kill_statistics`**.
 */
export const killStatisticsQueueName = 'kill_statistics' as const

export const killStatisticsTaskIdentifiers = {
  /** Boss chances from tibiamaps/tibia-kill-stats. */
  REBUILD: 'bazaar_kill_statistics',
  /**
   * One-time backfill from the archived tibiamaps kill-stats repo
   * (2022-08-23 → 2025-12-04). Idempotent via `auction_worker_state`.
   */
  ARCHIVE_BACKFILL: 'bazaar_kill_statistics_archive',
} as const

/** Smaller priority value runs first (elephantmq: 0 = highest priority). */
export const killStatisticsJobPriority = {
  /** Prefer finishing the one-time archive migration over daily rebuild. */
  ARCHIVE_BACKFILL: 0,
  REBUILD: 1,
} as const

export const killStatisticsSharedJobOpts = {
  maxAttempts: 3 as const,
}
