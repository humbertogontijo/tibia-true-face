import type { createDb } from '@tibia-true-face/db'
import type { Pool } from 'pg'
import { TIBIA_DATA_DOMAIN_IDS, type TibiaDataDomainId } from '@tibia-true-face/shared'
import { Queue, Worker, type Job, type Processor } from 'elephantmq'
import { EMQ_SCRAPER_DEFAULT_LOCK_DURATION_MS, workerAppConfig } from '../emq/config'
import { emqConnectionOpts } from '../emq/emq'
import { buildTibiaDataSchedulerTemplates } from '../emq/job-scheduler-templates'
import { registerJobSchedulers } from '../emq/register-job-schedulers'
import { logWorkerStart, withJobLogs } from '../emq/worker-log'
import { tibiaDataWorkerConcurrency } from '../emq/worker-concurrency'
import { tibiaDataQueueName, tibiaDataTaskId } from '../tibia-scraper-queues'
import { runTibiaDataDomainJob } from './jobs/run-tibia-data-domain'
import { superviseWorker } from '../worker-supervisor'

/**
 * Tibia **Data API** domain jobs (elephantmq queue: `tibia_data`).
 */
export async function startTibiaDataWorkerPool(args: {
  databaseUrl: string
  db: ReturnType<typeof createDb>
  sharedPgPool: Pool
}): Promise<{ worker: Worker; promise: Promise<void> }> {
  const { db, sharedPgPool } = args
  const concurrency = tibiaDataWorkerConcurrency()
  const taskNames = TIBIA_DATA_DOMAIN_IDS.map(tibiaDataTaskId).join('|')
  logWorkerStart({
    worker: 'tibia-data',
    queue: tibiaDataQueueName,
    concurrency,
    tasks: taskNames,
    extra: {
      domain_count: TIBIA_DATA_DOMAIN_IDS.length,
    },
  })

  const clientOpts = emqConnectionOpts(sharedPgPool)
  const q = new Queue(tibiaDataQueueName, clientOpts)
  await q.waitUntilReady()

  await registerJobSchedulers(
    q,
    buildTibiaDataSchedulerTemplates({
      skipKillstatistics: workerAppConfig.bossChances.skipBootstrap,
    }),
  )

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
    concurrency,
    lockDuration: EMQ_SCRAPER_DEFAULT_LOCK_DURATION_MS,
    maxStalledCount: 5,
  })
  await w.waitUntilReady()

  return { worker: w, promise: superviseWorker(w) }
}
