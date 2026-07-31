import { createDb } from '@tibia-true-face/db'
import { Queue } from 'elephantmq'
import type { Pool } from 'pg'
import { startAggregationWorkerPool } from './aggregation/pool'
import { tibiaOfficialQueueName } from '@tibia-true-face/emq-enqueue'
import { emqConnectionOpts } from './emq/emq'
import { logEmqRuntimeQueueSnapshot } from './emq/emq-startup-log'
import { createSharedWorkerPgPool } from './emq/shared-pg-pool'
import { aggregationQueueName } from './aggregation-queue'
import { killStatisticsQueueName } from './kill-statistics-queue'
import { observerQueueName } from './observer-queue'
import { tibiaDataQueueName } from './tibia-scraper-queues'
import { startTibiaDataWorkerPool } from './tibia-data/pool'
import { startKillStatisticsWorkerPool } from './kill-statistics/pool'
import { startObserverWorkerPool } from './observer/pool'
import { workerAppConfig } from './emq/config'
import { startTibiaOfficialWorkerPool } from './tibia-official/pool'

export type EmqWorkerRunner = {
  promise: Promise<void>
  close?: () => Promise<void>
}

let sharedPoolForShutdown: Pool | null = null

export async function shutdownWorkers(): Promise<void> {
  if (sharedPoolForShutdown) {
    await sharedPoolForShutdown.end()
    sharedPoolForShutdown = null
  }
}

/**
 * Bootstraps elephantmq workers: tibia-official (unless `BAZAAR_SKIP_SCRAPE`),
 * kill-statistics, observer, aggregation, tibia-data.
 * One shared `pg.Pool` backs every `Queue` / `Worker`.
 */
export async function bootstrapWorkers(
  databaseUrl: string,
  options: { workerPgPool?: Pool } = {},
): Promise<EmqWorkerRunner[]> {
  const sharedPgPool = options.workerPgPool ?? createSharedWorkerPgPool(databaseUrl)
  sharedPoolForShutdown = sharedPgPool

  const clientOpts = emqConnectionOpts(sharedPgPool)
  const producerQueues: Record<string, Queue> = {
    [tibiaOfficialQueueName]: new Queue(tibiaOfficialQueueName, clientOpts),
    [killStatisticsQueueName]: new Queue(killStatisticsQueueName, clientOpts),
    [observerQueueName]: new Queue(observerQueueName, clientOpts),
    [aggregationQueueName]: new Queue(aggregationQueueName, clientOpts),
    [tibiaDataQueueName]: new Queue(tibiaDataQueueName, clientOpts),
  }
  await Promise.all(Object.values(producerQueues).map((q) => q.waitUntilReady()))

  const db = createDb(databaseUrl)

  const runners: EmqWorkerRunner[] = []

  if (workerAppConfig.bazaar.skipScrape) {
    console.log(
      '[tibia-true-face-worker] skip tibia_official pool (BAZAAR_SKIP_SCRAPE)',
    )
  } else {
    const tibiaOfficial = await startTibiaOfficialWorkerPool({
      databaseUrl,
      db,
      sharedPgPool,
    })
    runners.push({
      promise: tibiaOfficial.promise,
      close: () => tibiaOfficial.worker.close(),
    })
  }

  if (workerAppConfig.bossChances.skipBootstrap) {
    console.log(
      '[tibia-true-face-worker] skip kill_statistics pool (BOSS_CHANCES_SKIP_BOOTSTRAP)',
    )
  } else {
    const killStatistics = await startKillStatisticsWorkerPool({
      databaseUrl,
      db,
      sharedPgPool,
    })
    runners.push({
      promise: killStatistics.promise,
      close: () => killStatistics.worker.close(),
    })
  }

  if (workerAppConfig.observer.skipBootstrap) {
    console.log(
      '[tibia-true-face-worker] skip observer pool (OBSERVER_MWC_SKIP_BOOTSTRAP)',
    )
  } else {
    const observer = await startObserverWorkerPool({
      databaseUrl,
      db,
      sharedPgPool,
    })
    runners.push({
      promise: observer.promise,
      close: () => observer.worker.close(),
    })
  }

  const aggregation = await startAggregationWorkerPool({
    databaseUrl,
    db,
    sharedPgPool,
  })
  const tibiaData = await startTibiaDataWorkerPool({
    databaseUrl,
    db,
    sharedPgPool,
  })

  await logEmqRuntimeQueueSnapshot({
    databaseUrl,
    queues: producerQueues,
  })

  runners.push(
    { promise: aggregation.promise },
    { promise: tibiaData.promise },
  )

  return runners
}
