import type { createDb } from '@tibia-true-face/db'
import type { Pool } from 'pg'
import {
  bazaarDetailRequestDelayMs,
  bazaarListPageDelayMs,
  bazaarScrapeFastHour,
  onBazaarTibiaHttpBlockedError,
  waitForBazaarTibiaHttpCooldown,
} from '@tibia-true-face/shared'
import { Queue, Worker, type Job, type Processor } from 'elephantmq'
import type { EnqueueJobFunction } from '../emq/enqueue-job'
import { emqConnectionOpts } from '../emq/emq'
import {
  bazaarQueueName,
  bazaarTaskIdentifiers,
  type BazaarParseJobPayload,
} from '@tibia-true-face/emq-enqueue'
import { bazaarWorkerConfig } from '../emq/config'
import type { WorkerJobContext } from '../emq/context'
import { logWorkerStart, withJobLogs } from '../emq/worker-log'
import { workerTibiaOfficialPoolConcurrency } from '../emq/pool-concurrency'
import { superviseWorker } from '../worker-supervisor'
import { runPastPollJob } from './jobs/past-poll'
import { runParseJob } from './jobs/parse'
import { runPollJob } from './jobs/poll'
import { registerEmqCronSchedulers } from '../emq/register-cron-schedulers'
import { buildBazaarPollCronItem } from '../emq/scraper-cron-items'

const SCRAPER_LOCK_MS = 900_000

/**
 * Tibia.com character trade (list/detail) via `@tibia-true-face/tibia-official`. Concurrency 1 by default
 * so poll/parse do not overlap.
 */
export async function startTibiaOfficialWorkerPool(args: {
  databaseUrl: string
  db: ReturnType<typeof createDb>
  sharedPgPool: Pool
  addJob: EnqueueJobFunction
}): Promise<{ worker: Worker; promise: Promise<void> }> {
  const { db, sharedPgPool, addJob } = args
  const conc = workerTibiaOfficialPoolConcurrency()
  logWorkerStart({
    worker: 'tibia-official',
    queue: bazaarQueueName,
    concurrency: conc,
    tasks: [
      bazaarTaskIdentifiers.POLL,
      bazaarTaskIdentifiers.PAST_POLL,
      bazaarTaskIdentifiers.PARSE,
    ].join('|'),
    extra: {
      poll_interval_min: bazaarWorkerConfig.poll.intervalMinutes,
      skip_past: bazaarWorkerConfig.poll.skipPastBackfill,
      bazaar_list_delay_ms: bazaarListPageDelayMs(),
      bazaar_detail_delay_ms: bazaarDetailRequestDelayMs(),
      bazaar_fast_hour: bazaarScrapeFastHour(),
    },
  })

  const clientOpts = emqConnectionOpts(sharedPgPool)
  const q = new Queue(bazaarQueueName, clientOpts)
  await q.waitUntilReady()
  await registerEmqCronSchedulers(q, [
    buildBazaarPollCronItem(bazaarWorkerConfig.poll.intervalMinutes),
  ])

  const processor: Processor = async (job: Job) => {
    const name = job.name
    const ctx: WorkerJobContext = { db, config: bazaarWorkerConfig, addJob }

    if (name === bazaarTaskIdentifiers.POLL) {
      await withJobLogs(
        'tibia-official',
        name,
        job,
        async () => {
          await waitForBazaarTibiaHttpCooldown()
          return await runPollJob(ctx)
        },
        { afterJobError: onBazaarTibiaHttpBlockedError },
      )
      return
    }

    if (name === bazaarTaskIdentifiers.PAST_POLL) {
      await withJobLogs(
        'tibia-official',
        name,
        job,
        async () => {
          await waitForBazaarTibiaHttpCooldown()
          return await runPastPollJob(ctx)
        },
        { afterJobError: onBazaarTibiaHttpBlockedError },
      )
      return
    }

    if (name === bazaarTaskIdentifiers.PARSE) {
      await withJobLogs(
        'tibia-official',
        name,
        job,
        async () => {
          await waitForBazaarTibiaHttpCooldown()
          return await runParseJob(ctx, job.data as BazaarParseJobPayload)
        },
        { afterJobError: onBazaarTibiaHttpBlockedError },
      )
      return
    }

    throw new Error(`unknown job name on bazaar queue: ${String(name)}`)
  }

  const w = new Worker(bazaarQueueName, processor, {
    ...clientOpts,
    concurrency: conc,
    lockDuration: SCRAPER_LOCK_MS,
    maxStalledCount: 5,
  })
  await w.waitUntilReady()

  return { worker: w, promise: superviseWorker(w) }
}
