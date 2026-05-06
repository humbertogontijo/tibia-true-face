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

/** Bazaar (`tibia-official`): fixed `concurrency` 1 unless we expose env later. */
export function bazaarWorkerConcurrency(): number {
  return 1
}

/** Aggregation queue worker `concurrency`; env `API_WORKER_AGGREGATION_CONCURRENCY`. */
export function aggregationWorkerConcurrency(): number {
  return readConcurrencyEnv(['API_WORKER_AGGREGATION_CONCURRENCY'], 1, 1)
}

/** Tibia Data queue worker `concurrency`; env `API_WORKER_TIBIA_DATA_CONCURRENCY`. */
export function tibiaDataWorkerConcurrency(): number {
  return readConcurrencyEnv(['API_WORKER_TIBIA_DATA_CONCURRENCY'], 10, 1)
}

/** TibiaWiki queue worker `concurrency`; env `API_WORKER_TIBIA_WIKI_CONCURRENCY`. */
export function tibiaWikiWorkerConcurrency(): number {
  return readConcurrencyEnv(['API_WORKER_TIBIA_WIKI_CONCURRENCY'], 2, 1)
}
