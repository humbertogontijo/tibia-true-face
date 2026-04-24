import type { createDb } from '@tibiagram/db'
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
  type BazaarParseJobPayload,
} from '@tibiagram/worker'
import { bazaarWorkerConfig } from '../graphile/config'
import type { BazaarWorkerCtx } from '../graphile/context'
import { graphileBazaarPoolConcurrency } from '../graphile/pool-concurrency'
import {
  withGraphileLockHeartbeat,
} from '../graphile/lock-support'
import { runPastPollJob } from '../job-handlers/bazaar/past-poll'
import { runParseJob } from '../job-handlers/bazaar/parse'
import { runPollJob } from '../job-handlers/bazaar/poll'
import { scheduleNextPoll } from '../bazaar/schedule-next-poll'

function logBazaarPoolBanner(concurrency: number): void {
  const pm = bazaarWorkerConfig.poll.intervalMinutes
  console.log(
    `[api-worker] graphile bazaar pool tasks=${bazaarTaskIdentifiers.POLL}|${bazaarTaskIdentifiers.PAST_POLL}|${bazaarTaskIdentifiers.PARSE} concurrency=${String(concurrency)} queue=bazaar pollIntervalMinutes=${pm} skipPastBackfill=${String(bazaarWorkerConfig.poll.skipPastBackfill)} fastHour=${bazaarScrapeFastHour()} listDelayMs=${bazaarListPageDelayMs()} detailDelayMs=${bazaarDetailRequestDelayMs()}`,
  )
}

/**
 * Graphile worker that **only** runs Tibia bazaar jobs. Kept at **concurrency 1** by default
 * so list/poll/parse never overlap (avoids hammering Tibia.com). Uses a separate `run()` from
 * {@link startGenerationGraphilePool} so rarity/boss jobs can still run in parallel on the host.
 */
export async function startBazaarGraphilePool(args: {
  databaseUrl: string
  db: ReturnType<typeof createDb>
}): Promise<Runner> {
  const { databaseUrl, db } = args
  const conc = graphileBazaarPoolConcurrency()
  logBazaarPoolBanner(conc)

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
  }

  return await run(
    {
      connectionString: databaseUrl,
      concurrency: conc,
      taskList,
      noHandleSignals: true,
      minResetLockedInterval: 120_000,
      maxResetLockedInterval: 300_000,
    },
    undefined,
    [],
  )
}
