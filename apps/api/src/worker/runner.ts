import { createDb } from '@tibiagram/db'
import {
  bazaarDetailRequestDelayMs,
  bazaarListPageDelayMs,
  bazaarScrapeFastHour,
  onBazaarTibiaHttpBlockedError,
  waitForBazaarTibiaHttpCooldown,
} from '@tibiagram/shared'
import { run, type JobHelpers, type Runner } from 'graphile-worker'
import {
  bazaarTaskIdentifiers,
  rarityCatalogTaskIdentifiers,
  type BazaarParseJobPayload,
} from '@tibiagram/worker'
import { bazaarWorkerConfig } from './config'
import type { BazaarWorkerCtx } from './context'
import {
  graphileWorkerSweepThresholdMs,
  startGraphileStaleLockSweeper,
  sweepStaleGraphileLocks,
  withGraphileLockHeartbeat,
} from './graphile-lock-support'
import { runPastPollJob } from './jobs/past-poll'
import { runParseJob } from './jobs/parse'
import { runPollJob } from './jobs/poll'
import { runRarityCatalogRebuildJob } from './jobs/rarity-catalog-rebuild'
import { scheduleNextPoll } from './schedule-next-poll'

/** Default: clear every lock on boot (single worker). Set `GRAPHILE_BOOT_CLEAR_ALL_LOCKS=0` to only unlock workers whose locks exceed `GRAPHILE_WORKER_SWEEP_THRESHOLD`. */
function bootStaleLockSweepMs(): number {
  return process.env.GRAPHILE_BOOT_CLEAR_ALL_LOCKS === '0'
    ? graphileWorkerSweepThresholdMs()
    : 0
}

function logWorkerBanner(): void {
  const pm = bazaarWorkerConfig.poll.intervalMinutes
  const rch = bazaarWorkerConfig.rarityCatalog.intervalHours
  console.log(
    `[api-worker] graphile-worker tasks=${bazaarTaskIdentifiers.POLL}|${bazaarTaskIdentifiers.PAST_POLL}|${bazaarTaskIdentifiers.PARSE} priority=parse:${1}>past:${2}>poll:${3} concurrency=2 queues=bazaar|rarity_catalog pollIntervalMinutes=${pm} skipPastBackfill=${bazaarWorkerConfig.poll.skipPastBackfill} fastHour=${bazaarScrapeFastHour()} listDelayMs=${bazaarListPageDelayMs()} detailDelayMs=${bazaarDetailRequestDelayMs()}`,
  )
  console.log(
    `[api-worker] rarity_catalog task=${rarityCatalogTaskIdentifiers.REBUILD} everyHours=${rch} skipRarityCatalog=${bazaarWorkerConfig.rarityCatalog.skip}`,
  )
}

/**
 * Starts Graphile Worker in-process (PostgreSQL-backed queue; replaces BullMQ + Redis).
 *
 * Graphile’s built-in stale-lock reset uses a **4-hour** threshold. We add a lock
 * heartbeat during tasks plus a faster sweeper; see `graphile-lock-support.ts`.
 */
export async function startGraphileWorker(
  databaseUrl: string,
): Promise<Runner> {
  await sweepStaleGraphileLocks(databaseUrl, bootStaleLockSweepMs())
  void startGraphileStaleLockSweeper(databaseUrl)

  const db = createDb(databaseUrl)

  const taskList = {
    [bazaarTaskIdentifiers.POLL]: async (
      _payload: unknown,
      helpers: JobHelpers,
    ) =>
      withGraphileLockHeartbeat(helpers, async () => {
        const ctx: BazaarWorkerCtx = {
          db,
          config: bazaarWorkerConfig,
          addJob: helpers.addJob,
        }
        try {
          await waitForBazaarTibiaHttpCooldown()
          await runPollJob(ctx)
          await scheduleNextPoll(
            helpers.addJob,
            bazaarWorkerConfig.poll.intervalMinutes,
          )
        } catch (e) {
          onBazaarTibiaHttpBlockedError(e)
          throw e
        }
      }),

    [bazaarTaskIdentifiers.PAST_POLL]: async (
      _payload: unknown,
      helpers: JobHelpers,
    ) =>
      withGraphileLockHeartbeat(helpers, async () => {
        const ctx: BazaarWorkerCtx = {
          db,
          config: bazaarWorkerConfig,
          addJob: helpers.addJob,
        }
        try {
          await waitForBazaarTibiaHttpCooldown()
          await runPastPollJob(ctx)
        } catch (e) {
          onBazaarTibiaHttpBlockedError(e)
          throw e
        }
      }),

    [bazaarTaskIdentifiers.PARSE]: async (
      payload: unknown,
      helpers: JobHelpers,
    ) =>
      withGraphileLockHeartbeat(helpers, async () => {
        const ctx: BazaarWorkerCtx = {
          db,
          config: bazaarWorkerConfig,
          addJob: helpers.addJob,
        }
        try {
          await waitForBazaarTibiaHttpCooldown()
          await runParseJob(ctx, payload as BazaarParseJobPayload)
        } catch (e) {
          onBazaarTibiaHttpBlockedError(e)
          throw e
        }
      }),

    [rarityCatalogTaskIdentifiers.REBUILD]: async (
      _payload: unknown,
      helpers: JobHelpers,
    ) =>
      withGraphileLockHeartbeat(helpers, async () => {
        const ctx: BazaarWorkerCtx = {
          db,
          config: bazaarWorkerConfig,
          addJob: helpers.addJob,
        }
        await runRarityCatalogRebuildJob(ctx)
      }),
  }

  logWorkerBanner()

  // No `crontab` file: pass `[]` so Graphile skips filesystem lookup (default is `./crontab`).
  // Tighter Graphile-internal reset scans don’t shorten the 4h SQL threshold; our sweeper does.
  return run(
    {
      connectionString: databaseUrl,
      concurrency: 2,
      taskList,
      noHandleSignals: true,
      minResetLockedInterval: 120_000,
      maxResetLockedInterval: 300_000,
    },
    undefined,
    [],
  )
}
