/**
 * Shared worker runtime config. Used by tibia-official (poll), aggregation (rarity / point stats),
 * and tibia-data (boss-chances delay). List/detail delays: `@tibia-true-face/shared` bazaar list/detail ms.
 *
 * `DATABASE_URL`, optional `BAZAAR_SKIP_PAST_BACKFILL`, `BAZAAR_SKIP_RARITY_CATALOG_REBUILD`, `BAZAAR_RARITY_CATALOG_INTERVAL_HOURS`,
 * `BAZAAR_SKIP_POINT_STATS_REBUILD`, `BAZAAR_POINT_STATS_INTERVAL_HOURS`, `BOSS_CHANCES_*`, etc.
 */

function optionalEnvFlag(name: string): boolean {
  return process.env[name] === '1' || process.env[name] === 'true'
}

function optionalEnvPositiveInt(name: string, defaultValue: number): number {
  const v = process.env[name]
  if (v == null || v === '') return defaultValue
  const n = Number(v)
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : defaultValue
}

export const BAZAAR_POLL_INTERVAL_MINUTES = 5

export const bazaarWorkerConfig = {
  poll: {
    intervalMinutes: BAZAAR_POLL_INTERVAL_MINUTES,
    skipServerSaveGuard: false,
    skipWorldsGuard: false,
    skipPastBackfill: optionalEnvFlag('BAZAAR_SKIP_PAST_BACKFILL'),
  },

  rarityCatalog: {
    intervalHours: optionalEnvPositiveInt('BAZAAR_RARITY_CATALOG_INTERVAL_HOURS', 1),
    skip: optionalEnvFlag('BAZAAR_SKIP_RARITY_CATALOG_REBUILD'),
  },

  pointStats: {
    intervalHours: optionalEnvPositiveInt('BAZAAR_POINT_STATS_INTERVAL_HOURS', 2),
    skip: optionalEnvFlag('BAZAAR_SKIP_POINT_STATS_REBUILD'),
  },

  worker: {
    /**
     * Chunk size when enqueueing many parse jobs after a list page (many small `add_job` calls).
     */
    flowBulkChunkSize: 100,
  },

  /**
   * Boss chances: full pipeline from kill statistics + `BOSS_CHANCES_HTTP_DELAY_MS` between GETs.
   * Scheduling uses {@link nextBossChancesFetchUtcMs} in `@tibia-true-face/shared` (15 min after daily
   * kill-stat update), not a fixed hours interval.
   */
  bossChances: {
    skipBootstrap: optionalEnvFlag('BOSS_CHANCES_SKIP_BOOTSTRAP'),
    httpDelayMs: optionalEnvPositiveInt('BOSS_CHANCES_HTTP_DELAY_MS', 1500),
  },
} as const
