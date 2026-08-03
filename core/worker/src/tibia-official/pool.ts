import type { createDb } from '@tibia-true-face/db'
import type { Pool } from 'pg'
import {
  bazaarDetailRequestDelayMs,
  bazaarListPageDelayMs,
  bazaarScrapeFastHour,
} from '@tibia-true-face/shared'
import {
  classifyTibiaBazaarHttpBlocked,
} from './bazaar-http-blocked'
import { Queue, RateLimitError, Worker, type Job, type Processor } from 'elephantmq'
import { EMQ_SCRAPER_DEFAULT_LOCK_DURATION_MS, workerAppConfig } from '../emq/config'
import { emqConnectionOpts } from '../emq/emq'
import {
  tibiaOfficialQueueName,
  tibiaOfficialTaskIdentifiers,
  type BazaarListPageJobPayload,
  type BazaarParseJobPayload,
} from '@tibia-true-face/emq-enqueue'
import type { WorkerJobContext } from '../emq/context'
import { logWorkerStart, withJobLogs } from '../emq/worker-log'
import { buildBazaarPollSchedulerTemplate } from '../emq/job-scheduler-templates'
import { registerJobSchedulers } from '../emq/register-job-schedulers'
import { bazaarWorkerConcurrency } from '../emq/worker-concurrency'
import { superviseWorker } from '../worker-supervisor'
import { killStatisticsTaskIdentifiers } from '../kill-statistics-queue'
import { runListPageJob } from './jobs/list-page'
import { runPastPollJob } from './jobs/past-poll'
import { runParseJob } from './jobs/parse'
import { runPollJob } from './jobs/poll'

async function rethrowEmqRateLimitWhenTibiaBazaarBlocked(
  err: unknown,
  worker: Worker,
): Promise<never> {
  const cooldownMs = classifyTibiaBazaarHttpBlocked(err)
  if (cooldownMs == null) throw err
  if (cooldownMs > 0) {
    await worker.rateLimit(cooldownMs)
  }
  const rateLimitErr = new RateLimitError()
  if (cooldownMs > 0) {
    ;(rateLimitErr as RateLimitError & { cooldownMs?: number }).cooldownMs = cooldownMs
  }
  throw rateLimitErr
}

/**
 * Tibia.com character-trade HTML scraping (`tibia_official` queue).
 * Kill-statistics and Observer run on their own queues/workers.
 */
export async function startTibiaOfficialWorkerPool(args: {
  databaseUrl: string
  db: ReturnType<typeof createDb>
  sharedPgPool: Pool
}): Promise<{ worker: Worker; promise: Promise<void> }> {
  const { db, sharedPgPool } = args
  const concurrency = bazaarWorkerConcurrency()
  const wOpts = workerAppConfig.bazaar.worker

  const schedulers = [
    buildBazaarPollSchedulerTemplate(workerAppConfig.bazaar.poll.repeatEveryMs),
  ]

  logWorkerStart({
    worker: 'tibia-official',
    queue: tibiaOfficialQueueName,
    concurrency,
    tasks: Object.values(tibiaOfficialTaskIdentifiers.bazaar).join('|'),
    extra: {
      poll_repeat_every_ms: workerAppConfig.bazaar.poll.repeatEveryMs,
      bazaar_list_delay_ms: bazaarListPageDelayMs(),
      bazaar_detail_delay_ms: bazaarDetailRequestDelayMs(),
      bazaar_fast_hour: bazaarScrapeFastHour(),
      worker_limiter_max: wOpts.limiter.max,
      worker_limiter_duration_ms: wOpts.limiter.duration,
      worker_maximum_rate_limit_delay_ms: wOpts.maximumRateLimitDelay,
      bazaar_http_blocked_cooldown_ms: wOpts.httpBlockedCooldownMs,
      bazaar_cf_challenge_cooldown_ms: wOpts.cloudflareChallengeCooldownMs,
      tibia_fetch_proxy: process.env.TIBIA_FETCH_PROXY?.trim() ? 'on' : 'off',
    },
  })

  const clientOpts = emqConnectionOpts(sharedPgPool)
  const q = new Queue(tibiaOfficialQueueName, clientOpts)
  await q.waitUntilReady()
  await registerJobSchedulers(q, schedulers)
  // Pre-split leftover: boss chances now live on `kill_statistics`.
  try {
    const removed = await q.removeJobScheduler('bazaar_kill_statistics_cron')
    if (removed) {
      console.log(
        '[tibia-true-face-worker] event=removed_legacy_scheduler queue=tibia_official id=bazaar_kill_statistics_cron',
      )
    }
  } catch (err) {
    console.warn(
      '[tibia-true-face-worker] event=remove_legacy_scheduler_failed queue=tibia_official id=bazaar_kill_statistics_cron',
      err,
    )
  }

  const processor: Processor = async (job: Job) => {
    const name = job.name
    const ctx: WorkerJobContext = { db, config: workerAppConfig }

    if (name === tibiaOfficialTaskIdentifiers.bazaar.POLL) {
      await withJobLogs('tibia-official', name, job, async () => {
        try {
          return await runPollJob(ctx, q)
        } catch (e) {
          await rethrowEmqRateLimitWhenTibiaBazaarBlocked(e, w)
        }
      })
      return
    }

    if (name === tibiaOfficialTaskIdentifiers.bazaar.PAST_POLL) {
      await withJobLogs('tibia-official', name, job, async () => {
        try {
          return await runPastPollJob(ctx, q)
        } catch (e) {
          await rethrowEmqRateLimitWhenTibiaBazaarBlocked(e, w)
        }
      })
      return
    }

    if (name === tibiaOfficialTaskIdentifiers.bazaar.LIST_PAGE) {
      await withJobLogs('tibia-official', name, job, async () => {
        try {
          return await runListPageJob(ctx, q, job.data as BazaarListPageJobPayload)
        } catch (e) {
          await rethrowEmqRateLimitWhenTibiaBazaarBlocked(e, w)
        }
      })
      return
    }

    if (name === tibiaOfficialTaskIdentifiers.bazaar.PARSE) {
      await withJobLogs('tibia-official', name, job, async () => {
        try {
          return await runParseJob(ctx, job.data as BazaarParseJobPayload)
        } catch (e) {
          await rethrowEmqRateLimitWhenTibiaBazaarBlocked(e, w)
        }
      })
      return
    }

    // Drain leftover rows from before kill-statistics got its own queue.
    if (
      name === killStatisticsTaskIdentifiers.REBUILD ||
      name === killStatisticsTaskIdentifiers.ARCHIVE_BACKFILL
    ) {
      await withJobLogs('tibia-official', name, job, async () => ({
        skip: 'moved_to_kill_statistics_queue',
      }))
      return
    }

    throw new Error(`unknown job name on tibia_official queue: ${String(name)}`)
  }

  const w = new Worker(tibiaOfficialQueueName, processor, {
    ...clientOpts,
    concurrency,
    lockDuration: EMQ_SCRAPER_DEFAULT_LOCK_DURATION_MS,
    maxStalledCount: 5,
    limiter: wOpts.limiter,
    maximumRateLimitDelay: wOpts.maximumRateLimitDelay,
  })
  await w.waitUntilReady()

  return { worker: w, promise: superviseWorker(w) }
}
