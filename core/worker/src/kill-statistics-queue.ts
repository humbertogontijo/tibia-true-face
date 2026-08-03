/**
 * Tibiamaps / boss-chances jobs. elephantmq queue name **`kill_statistics`**.
 */
export const killStatisticsQueueName = 'kill_statistics' as const

export const killStatisticsTaskIdentifiers = {
  /** Daily worker: tibiamaps `latest` for watermarked worlds. */
  REBUILD: 'bazaar_kill_statistics',
  /**
   * @deprecated Drain-only. History is migrate-time `boss-chances-migrate`.
   */
  ARCHIVE_BACKFILL: 'bazaar_kill_statistics_archive',
} as const

/** Smaller priority value runs first (elephantmq: 0 = highest priority). */
export const killStatisticsJobPriority = {
  ARCHIVE_BACKFILL: 0,
  REBUILD: 1,
} as const

export const killStatisticsSharedJobOpts = {
  maxAttempts: 3 as const,
}
