import type { createDb } from '@tibia-true-face/db'
import type { Pool } from 'pg'
import { Queue, Worker, type Job, type Processor } from 'elephantmq'
import {
  observerQueueName,
  observerSharedJobOpts,
  observerTaskIdentifiers,
} from '../observer-queue'
import { EMQ_SCRAPER_DEFAULT_LOCK_DURATION_MS, workerAppConfig } from '../emq/config'
import { emqConnectionOpts } from '../emq/emq'
import { enqueueOnQueues } from '../emq/enqueue-job'
import {
  buildObserverMwcSchedulerTemplate,
  OBSERVER_MWC_LEGACY_SCHEDULER_ID,
} from '../emq/job-scheduler-templates'
import { registerJobSchedulers } from '../emq/register-job-schedulers'
import { observerWorkerConcurrency } from '../emq/worker-concurrency'
import { logWorkerStart, withJobLogs } from '../emq/worker-log'
import { superviseWorker } from '../worker-supervisor'
import { runMiniWorldChangeSyncJob } from '../tibia-official/jobs/mini-world-change-sync'

/**
 * Tibia Observer MWC sync. Dedicated queue so bazaar / kill-stats cannot starve SS→boot polling.
 */
export async function startObserverWorkerPool(args: {
  databaseUrl: string
  db: ReturnType<typeof createDb>
  sharedPgPool: Pool
}): Promise<{ worker: Worker; promise: Promise<void> }> {
  const { db, sharedPgPool } = args
  const concurrency = observerWorkerConcurrency()

  const schedulers = workerAppConfig.observer.skipBootstrap
    ? []
    : [buildObserverMwcSchedulerTemplate()]

  logWorkerStart({
    worker: 'observer',
    queue: observerQueueName,
    concurrency,
    tasks: observerTaskIdentifiers.MWC_SYNC,
  })

  const clientOpts = emqConnectionOpts(sharedPgPool)
  const q = new Queue(observerQueueName, clientOpts)
  await q.waitUntilReady()
  try {
    await (await q.jobScheduler).removeJobScheduler(OBSERVER_MWC_LEGACY_SCHEDULER_ID)
  } catch {
    // ignore — legacy id may never have existed on this queue
  }
  await registerJobSchedulers(q, schedulers)
  if (!workerAppConfig.observer.skipBootstrap) {
    await enqueueOnQueues(
      { [observerQueueName]: q },
      observerTaskIdentifiers.MWC_SYNC,
      {},
      {
        queueName: observerQueueName,
        jobKey: 'observer_mwc_sync_pool_start',
        jobKeyMode: 'replace',
        maxAttempts: observerSharedJobOpts.maxAttempts,
        runAt: new Date(),
      },
    )
  }

  const processor: Processor = async (job: Job) => {
    const name = job.name

    if (name === observerTaskIdentifiers.MWC_SYNC) {
      await withJobLogs('observer', name, job, async () => {
        return await runMiniWorldChangeSyncJob(db)
      })
      return
    }

    throw new Error(`unknown job name on observer queue: ${String(name)}`)
  }

  const w = new Worker(observerQueueName, processor, {
    ...clientOpts,
    concurrency,
    lockDuration: EMQ_SCRAPER_DEFAULT_LOCK_DURATION_MS,
    maxStalledCount: 5,
  })
  await w.waitUntilReady()

  return { worker: w, promise: superviseWorker(w) }
}
