function readIntEnv(names: readonly string[], defaultValue: number, min: number): number {
  for (const name of names) {
    const v = process.env[name]
    if (v != null && v !== '') {
      const n = Number(v)
      if (Number.isFinite(n) && n >= min) return Math.floor(n)
    }
  }
  return defaultValue
}

/**
 * Tibia.com character trade — always **1** (serial poll/parse; never raise without strong reason).
 * Env overrides for this process are ignored so the official scraper always runs a single in-flight job.
 */
export function workerTibiaOfficialPoolConcurrency(): number {
  return 1
}

/**
 * DB aggregation (rarity catalog, point stats, …). Default `1`.
 * Override: `API_WORKER_AGGREGATION_CONCURRENCY`.
 */
export function workerAggregationPoolConcurrency(): number {
  return readIntEnv(['API_WORKER_AGGREGATION_CONCURRENCY'], 1, 1)
}

/**
 * Tibia Data API package domains (+ sub-item jobs on the same queue). Default `10`.
 * Override: `API_WORKER_TIBIA_DATA_CONCURRENCY`.
 */
export function workerTibiaDataPoolConcurrency(): number {
  return readIntEnv(['API_WORKER_TIBIA_DATA_CONCURRENCY'], 10, 1)
}

/**
 * TibiaWiki scraper package domains (catalog loads). Default `2`.
 * Override: `API_WORKER_TIBIA_WIKI_CONCURRENCY`.
 */
export function workerTibiaWikiPoolConcurrency(): number {
  return readIntEnv(['API_WORKER_TIBIA_WIKI_CONCURRENCY'], 2, 1)
}
