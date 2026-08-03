import type { createDb } from '@tibia-true-face/db'
import type { Pool } from 'pg'
import { Queue, Worker, type Job, type Processor } from 'elephantmq'
import {
  observerQueueName,
  observerTaskIdentifiers,
} from '../observer-queue'
import { EMQ_SCRAPER_DEFAULT_LOCK_DURATION_MS, workerAppConfig } from '../emq/config'
import { emqConnectionOpts } from '../emq/emq'
import {
  buildObserverMwcSchedulerTemplate,
  buildObserverRaidsSchedulerTemplate,
} from '../emq/job-scheduler-templates'
import { registerJobSchedulers } from '../emq/register-job-schedulers'
import { observerWorkerConcurrency } from '../emq/worker-concurrency'
import { logWorkerStart, withJobLogs } from '../emq/worker-log'
import { superviseWorker } from '../worker-supervisor'
import { runMiniWorldChangePlanJob } from '../tibia-official/jobs/mini-world-change-plan'
import { runMiniWorldChangeWorldJob } from '../tibia-official/jobs/mini-world-change-world'
import { runObserverRaidsPlanJob } from '../tibia-official/jobs/observer-raids-plan'

/**
 * Tibia Observer MWC + raids/boosts. Dedicated queue so bazaar / kill-stats
 * cannot starve SS→boot polling. Concurrency limits Observer.tibia.com RPS.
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
    : [
        buildObserverMwcSchedulerTemplate(),
        buildObserverRaidsSchedulerTemplate(),
      ]

  logWorkerStart({
    worker: 'observer',
    queue: observerQueueName,
    concurrency,
    tasks: `${observerTaskIdentifiers.MWC_PLAN},${observerTaskIdentifiers.MWC_WORLD},${observerTaskIdentifiers.RAIDS_PLAN}`,
  })

  const clientOpts = emqConnectionOpts(sharedPgPool)
  const q = new Queue(observerQueueName, clientOpts)
  await q.waitUntilReady()
  await registerJobSchedulers(q, schedulers)

  const processor: Processor = async (job: Job) => {
    const name = job.name

    if (name === observerTaskIdentifiers.MWC_PLAN) {
      await withJobLogs('observer', name, job, async () => {
        return await runMiniWorldChangePlanJob(db, q)
      })
      return
    }

    if (name === observerTaskIdentifiers.MWC_WORLD) {
      await withJobLogs('observer', name, job, async () => {
        return await runMiniWorldChangeWorldJob(db, q, job.data)
      })
      return
    }

    if (name === observerTaskIdentifiers.RAIDS_PLAN) {
      await withJobLogs('observer', name, job, async () => {
        return await runObserverRaidsPlanJob(db)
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
