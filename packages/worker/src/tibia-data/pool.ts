import type { createDb } from '@tibia-true-face/db'
import type { Pool } from 'pg'
import { TIBIA_DATA_DOMAIN_IDS, type TibiaDataDomainId } from '@tibia-true-face/shared'
import { Queue, Worker, type Job, type Processor } from 'elephantmq'
import { buildTibiaDataCronItems } from '../emq/scraper-cron-items'
import { workerTibiaDataPoolConcurrency } from '../emq/pool-concurrency'
import { logWorkerStart, withJobLogs } from '../emq/worker-log'
import { bazaarWorkerConfig } from '../emq/config'
import { emqConnectionOpts } from '../emq/emq'
import { registerEmqCronSchedulers } from '../emq/register-cron-schedulers'
import { tibiaDataQueueName, tibiaDataTaskId } from '../tibia-scraper-queues'
import { runTibiaDataDomainJob } from './jobs/run-tibia-data-domain'
import { superviseWorker } from '../worker-supervisor'

const SCRAPER_LOCK_MS = 900_000

/**
 * Tibia **Data API** domain jobs (elephantmq queue: `tibia_data`).
 */
export async function startTibiaDataWorkerPool(args: {
  databaseUrl: string
  db: ReturnType<typeof createDb>
  sharedPgPool: Pool
}): Promise<{ worker: Worker; promise: Promise<void> }> {
  const { db, sharedPgPool } = args
  const conc = workerTibiaDataPoolConcurrency()
  const taskNames = TIBIA_DATA_DOMAIN_IDS.map(tibiaDataTaskId).join('|')
  logWorkerStart({
    worker: 'tibia-data',
    queue: tibiaDataQueueName,
    concurrency: conc,
    tasks: taskNames,
    extra: {
      domain_count: TIBIA_DATA_DOMAIN_IDS.length,
    },
  })

  const clientOpts = emqConnectionOpts(sharedPgPool)
  const q = new Queue(tibiaDataQueueName, clientOpts)
  await q.waitUntilReady()

  const cronItems = buildTibiaDataCronItems({
    skipKillstatistics: bazaarWorkerConfig.bossChances.skipBootstrap,
  })
  await registerEmqCronSchedulers(q, cronItems)

  const processor: Processor = async (job: Job) => {
    const name = job.name

    for (const domain of TIBIA_DATA_DOMAIN_IDS) {
      const id = tibiaDataTaskId(domain)
      if (name === id) {
        await withJobLogs('tibia-data', id, job, () =>
          runTibiaDataDomainJob({
            db,
            domain: domain as TibiaDataDomainId,
          }),
        )
        return
      }
    }

    throw new Error(`unknown job name on tibia_data queue: ${String(name)}`)
  }

  const w = new Worker(tibiaDataQueueName, processor, {
    ...clientOpts,
    concurrency: conc,
    lockDuration: SCRAPER_LOCK_MS,
    maxStalledCount: 5,
  })
  await w.waitUntilReady()

  return { worker: w, promise: superviseWorker(w) }
}
