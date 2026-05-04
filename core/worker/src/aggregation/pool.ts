import type { createDb } from '@tibia-true-face/db'
import type { Pool } from 'pg'
import { Queue, Worker, type Job, type Processor } from 'elephantmq'
import {
  aggregationQueueName,
  pointStatsTaskIdentifiers,
  rarityCatalogTaskIdentifiers,
} from '../aggregation-queue'
import { bazaarWorkerConfig } from '../emq/config'
import type { WorkerJobContext } from '../emq/context'
import type { EnqueueJobFunction } from '../emq/enqueue-job'
import { emqConnectionOpts } from '../emq/emq'
import { registerEmqCronSchedulers } from '../emq/register-cron-schedulers'
import { buildAggregationMaintenanceCronItems } from '../emq/scraper-cron-items'
import { logWorkerStart, withJobLogs } from '../emq/worker-log'
import { workerAggregationPoolConcurrency } from '../emq/pool-concurrency'
import { superviseWorker } from '../worker-supervisor'
import { runPointStatsRebuildJob } from './jobs/point-stats-rebuild'
import { runRarityCatalogRebuildJob } from './jobs/rarity-catalog-rebuild'

const SCRAPER_LOCK_MS = 900_000

/**
 * DB aggregation jobs (rarity %, point-stats, …) — not tied to a single scraper package.
 */
export async function startAggregationWorkerPool(args: {
  databaseUrl: string
  db: ReturnType<typeof createDb>
  sharedPgPool: Pool
  addJob: EnqueueJobFunction
}): Promise<{ worker: Worker; promise: Promise<void> }> {
  const { db, sharedPgPool, addJob } = args
  const conc = workerAggregationPoolConcurrency()
  logWorkerStart({
    worker: 'aggregation',
    queue: aggregationQueueName,
    concurrency: conc,
    tasks: [rarityCatalogTaskIdentifiers.REBUILD, pointStatsTaskIdentifiers.REBUILD].join(
      '|',
    ),
  })

  const clientOpts = emqConnectionOpts(sharedPgPool)
  const q = new Queue(aggregationQueueName, clientOpts)
  await q.waitUntilReady()

  const cronItems = buildAggregationMaintenanceCronItems({
    rarityCatalog: bazaarWorkerConfig.rarityCatalog,
    pointStats: bazaarWorkerConfig.pointStats,
  })
  await registerEmqCronSchedulers(q, cronItems)

  const processor: Processor = async (job: Job) => {
    const name = job.name
    const ctx: WorkerJobContext = { db, config: bazaarWorkerConfig, addJob }

    if (name === rarityCatalogTaskIdentifiers.REBUILD) {
      await withJobLogs('aggregation', name, job, () => runRarityCatalogRebuildJob(ctx))
      return
    }
    if (name === pointStatsTaskIdentifiers.REBUILD) {
      await withJobLogs('aggregation', name, job, () => runPointStatsRebuildJob(ctx))
      return
    }

    throw new Error(`unknown job name on aggregation queue: ${String(name)}`)
  }

  const w = new Worker(aggregationQueueName, processor, {
    ...clientOpts,
    concurrency: conc,
    lockDuration: SCRAPER_LOCK_MS,
    maxStalledCount: 5,
  })
  await w.waitUntilReady()

  return { worker: w, promise: superviseWorker(w) }
}
