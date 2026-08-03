import type { createDb } from '@tibia-true-face/db'
import type { Pool } from 'pg'
import { isBossChancesFetchDue } from '@tibia-true-face/shared'
import { bossChances } from '@tibia-true-face/db/schema'
import { asc } from 'drizzle-orm'
import { Queue, Worker, type Job, type Processor } from 'elephantmq'
import {
  killStatisticsQueueName,
  killStatisticsTaskIdentifiers,
} from '../kill-statistics-queue'
import { EMQ_SCRAPER_DEFAULT_LOCK_DURATION_MS, workerAppConfig } from '../emq/config'
import { emqConnectionOpts } from '../emq/emq'
import { buildBossChancesSchedulerTemplate } from '../emq/job-scheduler-templates'
import { registerJobSchedulers } from '../emq/register-job-schedulers'
import { killStatisticsWorkerConcurrency } from '../emq/worker-concurrency'
import { logWorkerStart, withJobLogs } from '../emq/worker-log'
import { superviseWorker } from '../worker-supervisor'
import { runBossChancesArchiveBackfillJob } from '../tibia-official/jobs/kill-statistics-archive'
import { runBossChancesRebuildJob } from '../tibia-official/jobs/kill-statistics-rebuild'

/** If the oldest `boss_chances` row is older than this, run latest outside the daily window. */
const BOSS_CHANCES_STALE_MS = 30 * 60 * 60 * 1000

async function bossChancesTableEmpty(
  db: ReturnType<typeof createDb>,
): Promise<boolean> {
  const [row] = await db.select({ worldName: bossChances.worldName }).from(bossChances).limit(1)
  return row == null
}

/** True when no rows exist or the oldest row is older than {@link BOSS_CHANCES_STALE_MS}. */
async function bossChancesDataStale(
  db: ReturnType<typeof createDb>,
  nowMs: number = Date.now(),
): Promise<boolean> {
  const [row] = await db
    .select({ updatedAt: bossChances.updatedAt })
    .from(bossChances)
    .orderBy(asc(bossChances.updatedAt))
    .limit(1)
  if (row == null) return true
  return nowMs - row.updatedAt.getTime() >= BOSS_CHANCES_STALE_MS
}

/**
 * Tibiamaps kill-stats → boss chances (latest only).
 * Full history + gap fill: migrate-time `boss-chances-migrate`.
 */
export async function startKillStatisticsWorkerPool(args: {
  databaseUrl: string
  db: ReturnType<typeof createDb>
  sharedPgPool: Pool
}): Promise<{ worker: Worker; promise: Promise<void> }> {
  const { db, sharedPgPool } = args
  const concurrency = killStatisticsWorkerConcurrency()

  const schedulers = workerAppConfig.bossChances.skipBootstrap
    ? []
    : [buildBossChancesSchedulerTemplate()]

  logWorkerStart({
    worker: 'kill-statistics',
    queue: killStatisticsQueueName,
    concurrency,
    tasks: killStatisticsTaskIdentifiers.REBUILD,
  })

  const clientOpts = emqConnectionOpts(sharedPgPool)
  const q = new Queue(killStatisticsQueueName, clientOpts)
  await q.waitUntilReady()
  await registerJobSchedulers(q, schedulers)

  const processor: Processor = async (job: Job) => {
    const name = job.name

    if (name === killStatisticsTaskIdentifiers.REBUILD) {
      await withJobLogs('kill-statistics', name, job, async () => {
        const due = isBossChancesFetchDue()
        const empty = !due && (await bossChancesTableEmpty(db))
        const stale = !due && !empty && (await bossChancesDataStale(db))
        if (!due && !empty && !stale) {
          return { skip: 'boss_chances_not_due' }
        }
        if (empty) {
          console.log(
            '[kill-statistics-latest] boss_chances empty; run boss-chances-migrate for history',
          )
        } else if (stale) {
          console.log(
            '[kill-statistics-latest] stale boss_chances; ignoring due window',
          )
        }
        return await runBossChancesRebuildJob(db)
      })
      return
    }

    // Drain leftover cooperative-archive jobs after the migrate cutover.
    if (name === killStatisticsTaskIdentifiers.ARCHIVE_BACKFILL) {
      await withJobLogs('kill-statistics', name, job, async () => {
        return await runBossChancesArchiveBackfillJob(db, q)
      })
      return
    }

    throw new Error(`unknown job name on kill_statistics queue: ${String(name)}`)
  }

  const w = new Worker(killStatisticsQueueName, processor, {
    ...clientOpts,
    concurrency,
    lockDuration: EMQ_SCRAPER_DEFAULT_LOCK_DURATION_MS,
    maxStalledCount: 5,
  })
  await w.waitUntilReady()

  return { worker: w, promise: superviseWorker(w) }
}
