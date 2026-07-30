import type { createDb } from '@tibia-true-face/db'
import type { Pool } from 'pg'
import {
  bazaarDetailRequestDelayMs,
  bazaarListPageDelayMs,
  bazaarScrapeFastHour,
  isBossChancesFetchDue,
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
import { buildBazaarPollSchedulerTemplate, buildBossChancesSchedulerTemplate, buildObserverMwcSchedulerTemplate } from '../emq/job-scheduler-templates'
import { registerJobSchedulers } from '../emq/register-job-schedulers'
import { bazaarWorkerConcurrency } from '../emq/worker-concurrency'
import { superviseWorker } from '../worker-supervisor'
import { runBossChancesRebuildJob } from './jobs/kill-statistics-rebuild'
import { runMiniWorldChangeSyncJob } from './jobs/mini-world-change-sync'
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
 * Tibia.com HTML scraping (character trade) and tibiamaps kill-stats ingest via
 * `@tibia-true-face/tibia-official` / `@tibia-true-face/tibia-data`.
 * Bazaar poll enqueues staggered {@link tibiaOfficialTaskIdentifiers.bazaar.LIST_PAGE} jobs;
 * each list page enqueues parse jobs for new ids. Pacing uses {@link bazaarListPageDelayMs},
 * job `delay`, EMQ rate limiting, and 403/429 cooldowns.
 * Concurrency defaults to 1 ({@link bazaarWorkerConcurrency}) so only one Tibia HTTP job runs at a time.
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
  if (!workerAppConfig.bossChances.skipBootstrap) {
    schedulers.push(buildBossChancesSchedulerTemplate())
  }
  if (!workerAppConfig.observer.skipBootstrap && process.env.OBSERVER_BEARER_TOKEN?.trim()) {
    schedulers.push(buildObserverMwcSchedulerTemplate())
  }

  logWorkerStart({
    worker: 'tibia-official',
    queue: tibiaOfficialQueueName,
    concurrency,
    tasks: [
      ...Object.values(tibiaOfficialTaskIdentifiers.bazaar),
      ...(workerAppConfig.bossChances.skipBootstrap
        ? []
        : [tibiaOfficialTaskIdentifiers.killStatistics.REBUILD]),
      ...(workerAppConfig.observer.skipBootstrap || !process.env.OBSERVER_BEARER_TOKEN?.trim()
        ? []
        : [tibiaOfficialTaskIdentifiers.observer.MWC_SYNC]),
    ].join('|'),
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

    if (name === tibiaOfficialTaskIdentifiers.killStatistics.REBUILD) {
      await withJobLogs('tibia-official', name, job, async () => {
        if (!isBossChancesFetchDue()) {
          return { skip: 'boss_chances_not_due' }
        }
        try {
          return await runBossChancesRebuildJob(db)
        } catch (e) {
          await rethrowEmqRateLimitWhenTibiaBazaarBlocked(e, w)
        }
      })
      return
    }

    if (name === tibiaOfficialTaskIdentifiers.observer.MWC_SYNC) {
      await withJobLogs('tibia-official', name, job, async () => {
        return await runMiniWorldChangeSyncJob(db)
      })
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
