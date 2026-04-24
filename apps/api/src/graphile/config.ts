/**
 * Bazaar Graphile Worker: `concurrency` via separate `bazaar` vs `rarity_catalog` queues + pool size.
 * List / detail delays: `@tibiagram/shared` `bazaarListPageDelayMs` / `bazaarDetailRequestDelayMs`
 *
 * Environment: `DATABASE_URL`, optional `BAZAAR_SKIP_PAST_BACKFILL=1` so the past-list task exits immediately,
 * `auction_worker_state` row `bazaar:past-list-ingest:complete` after a successful one-time walk.
 * Optional `BAZAAR_SKIP_RARITY_CATALOG_REBUILD=1` and `BAZAAR_RARITY_CATALOG_INTERVAL_HOURS` (default 1).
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

  worker: {
    /**
     * Chunk size when enqueueing many parse jobs after a list page (many small `add_job` calls).
     */
    flowBulkChunkSize: 100,
  },

  /**
   * Boss chances: full pipeline from kill statistics + `BOSS_CHANCES_HTTP_DELAY_MS` between GETs.
   * Scheduling uses {@link nextBossChancesFetchUtcMs} in `@tibiagram/shared` (15 min after daily
   * kill-stat update), not a fixed hours interval.
   */
  bossChances: {
    skipBootstrap: optionalEnvFlag('BOSS_CHANCES_SKIP_BOOTSTRAP'),
    httpDelayMs: optionalEnvPositiveInt('BOSS_CHANCES_HTTP_DELAY_MS', 1500),
  },
} as const
