import type { createDb } from '@tibia-true-face/db'
import type { Pool } from 'pg'
import { Queue, Worker, type Job, type Processor } from 'elephantmq'
import {
  aggregationQueueName,
  pointStatsTaskIdentifiers,
  rarityCatalogTaskIdentifiers,
} from '../aggregation-queue'
import { EMQ_SCRAPER_DEFAULT_LOCK_DURATION_MS, workerAppConfig } from '../emq/config'
import type { WorkerJobContext } from '../emq/context'
import type { EnqueueJobFunction } from '../emq/enqueue-job'
import { emqConnectionOpts } from '../emq/emq'
import { buildAggregationSchedulerTemplates } from '../emq/job-scheduler-templates'
import { registerJobSchedulers } from '../emq/register-job-schedulers'
import { logWorkerStart, withJobLogs } from '../emq/worker-log'
import { aggregationWorkerConcurrency } from '../emq/worker-concurrency'
import { superviseWorker } from '../worker-supervisor'
import { runPointStatsRebuildJob } from './jobs/point-stats-rebuild'
import { runRarityCatalogRebuildJob } from './jobs/rarity-catalog-rebuild'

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
  const concurrency = aggregationWorkerConcurrency()
  logWorkerStart({
    worker: 'aggregation',
    queue: aggregationQueueName,
    concurrency,
    tasks: [rarityCatalogTaskIdentifiers.REBUILD, pointStatsTaskIdentifiers.REBUILD].join(
      '|',
    ),
  })

  const clientOpts = emqConnectionOpts(sharedPgPool)
  const q = new Queue(aggregationQueueName, clientOpts)
  await q.waitUntilReady()

  await registerJobSchedulers(
    q,
    buildAggregationSchedulerTemplates({
      rarityCatalog: workerAppConfig.rarityCatalog,
      pointStats: workerAppConfig.pointStats,
    }),
  )

  const processor: Processor = async (job: Job) => {
    const name = job.name
    const ctx: WorkerJobContext = { db, config: workerAppConfig, addJob }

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
    concurrency,
    lockDuration: EMQ_SCRAPER_DEFAULT_LOCK_DURATION_MS,
    maxStalledCount: 5,
  })
  await w.waitUntilReady()

  return { worker: w, promise: superviseWorker(w) }
}
