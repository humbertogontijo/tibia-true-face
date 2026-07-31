/**
 * Elephantmq {@link import('elephantmq').WorkerOptions.concurrency} per queue pool.
 */

function readConcurrencyEnv(names: readonly string[], defaultValue: number, min: number): number {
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
 * Tibia.com HTML worker (`tibia_official` queue) `concurrency`.
 * Default 1 so Tibia HTTP jobs do not overlap (403/429 pacing). Env: `BAZAAR_WORKER_CONCURRENCY`,
 * `API_WORKER_BAZAAR_CONCURRENCY`.
 */
export function bazaarWorkerConcurrency(): number {
  return readConcurrencyEnv(
    ['BAZAAR_WORKER_CONCURRENCY', 'API_WORKER_BAZAAR_CONCURRENCY'],
    1,
    1,
  )
}

/** Aggregation queue worker `concurrency`; env `API_WORKER_AGGREGATION_CONCURRENCY`. */
export function aggregationWorkerConcurrency(): number {
  return readConcurrencyEnv(['API_WORKER_AGGREGATION_CONCURRENCY'], 1, 1)
}

/** Kill-statistics queue worker `concurrency`; env `API_WORKER_KILL_STATISTICS_CONCURRENCY`. */
export function killStatisticsWorkerConcurrency(): number {
  return readConcurrencyEnv(['API_WORKER_KILL_STATISTICS_CONCURRENCY'], 1, 1)
}

/** Observer queue worker `concurrency`; env `API_WORKER_OBSERVER_CONCURRENCY`. */
export function observerWorkerConcurrency(): number {
  return readConcurrencyEnv(['API_WORKER_OBSERVER_CONCURRENCY'], 1, 1)
}

/** Tibia Data queue worker `concurrency`; env `API_WORKER_TIBIA_DATA_CONCURRENCY`. */
export function tibiaDataWorkerConcurrency(): number {
  return readConcurrencyEnv(['API_WORKER_TIBIA_DATA_CONCURRENCY'], 10, 1)
}
