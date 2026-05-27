import type { createDb } from '@tibia-true-face/db'
import type { Pool } from 'pg'
import {
  bazaarDetailRequestDelayMs,
  bazaarListPageDelayMs,
  bazaarScrapeFastHour,
} from '@tibia-true-face/shared'
import { logTibiaOfficialBazaarHttpBlocked } from '@tibia-true-face/tibia-official'
import { Queue, RateLimitError, Worker, type Job, type Processor } from 'elephantmq'
import { EMQ_SCRAPER_DEFAULT_LOCK_DURATION_MS, workerAppConfig } from '../emq/config'
import { emqConnectionOpts } from '../emq/emq'
import {
  tibiaOfficialQueueName,
  tibiaOfficialTaskIdentifiers,
  type BazaarParseJobPayload,
} from '@tibia-true-face/emq-enqueue'
import type { WorkerJobContext } from '../emq/context'
import { logWorkerStart, withJobLogs } from '../emq/worker-log'
import { buildBazaarPollSchedulerTemplate, buildBossChancesSchedulerTemplate } from '../emq/job-scheduler-templates'
import { registerJobSchedulers } from '../emq/register-job-schedulers'
import { bazaarWorkerConcurrency } from '../emq/worker-concurrency'
import { superviseWorker } from '../worker-supervisor'
import { runBossChancesRebuildJob } from './jobs/kill-statistics-rebuild'
import { runPastPollJob } from './jobs/past-poll'
import { runParseJob } from './jobs/parse'
import { runPollJob } from './jobs/poll'

const TIBIA_BAZAAR_BLOCKED_STATUS_RE = /\bbad status (403|429)\b/

function tibiaHttpBlockedCooldownMs(err: Error): number {
  const base = workerAppConfig.bazaar.worker.httpBlockedCooldownMs
  if (!err.message.includes('cloudflare_challenge')) {
    return base
  }
  return Math.max(base, workerAppConfig.bazaar.worker.cloudflareChallengeCooldownMs)
}

/**
 * Bazaar 403/429 → {@link Worker.rateLimit} for {@link tibiaHttpBlockedCooldownMs}, then
 * `RateLimitError` so the job returns to wait until the limit window expires.
 * (The EMQ limiter alone only backs off ~`BAZAAR_EMQ_RATE_LIMIT_DURATION_MS`, not minutes.)
 */
async function rethrowEmqRateLimitWhenTibiaBazaarBlocked(
  err: unknown,
  worker: Worker,
): Promise<never> {
  if (!(err instanceof Error)) throw err
  if (!TIBIA_BAZAAR_BLOCKED_STATUS_RE.test(err.message)) throw err
  logTibiaOfficialBazaarHttpBlocked(err)
  const cooldownMs = tibiaHttpBlockedCooldownMs(err)
  if (cooldownMs > 0) {
    console.warn(
      `[tibia-true-face-worker] event=bazaar_http_blocked_cooldown ms=${String(cooldownMs)}`,
    )
    await worker.rateLimit(cooldownMs)
  }
  const rateLimitErr = new RateLimitError()
  if (cooldownMs > 0) {
    ;(rateLimitErr as RateLimitError & { cooldownMs?: number }).cooldownMs = cooldownMs
  }
  throw rateLimitErr
}

/**
 * Tibia.com HTML scraping (character trade, kill statistics) via `@tibia-true-face/tibia-official`.
 * Bazaar poll flow follows exevo-pan timing: server-save / worlds preflight, list pages with
 * {@link bazaarListPageDelayMs}, then parse jobs only for ids not yet in DB at {@link bazaarDetailRequestDelayMs}.
 * Concurrency is fixed at 1 so poll, parse, and kill-stats never overlap.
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

  logWorkerStart({
    worker: 'tibia-official',
    queue: tibiaOfficialQueueName,
    concurrency,
    tasks: [
      ...Object.values(tibiaOfficialTaskIdentifiers.bazaar),
      ...(workerAppConfig.bossChances.skipBootstrap
        ? []
        : [tibiaOfficialTaskIdentifiers.killStatistics.REBUILD]),
    ].join('|'),
    extra: {
      poll_repeat_every_ms: workerAppConfig.bazaar.poll.repeatEveryMs,
      skip_past_backfill: workerAppConfig.bazaar.poll.skipPastBackfill,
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
        try {
          return await runBossChancesRebuildJob(db)
        } catch (e) {
          await rethrowEmqRateLimitWhenTibiaBazaarBlocked(e, w)
        }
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
