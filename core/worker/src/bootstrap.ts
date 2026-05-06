import { createDb } from '@tibia-true-face/db'
import { Queue } from 'elephantmq'
import type { Pool } from 'pg'
import { startAggregationWorkerPool } from './aggregation/pool'
import { bazaarQueueName } from '@tibia-true-face/emq-enqueue'
import { createEnqueueJob } from './emq/enqueue-job'
import { emqConnectionOpts } from './emq/emq'
import { logEmqRuntimeQueueSnapshot } from './emq/emq-startup-log'
import { createSharedWorkerPgPool } from './emq/shared-pg-pool'
import { aggregationQueueName } from './aggregation-queue'
import {
  tibiaDataQueueName,
  tibiaWikiQueueName,
} from './tibia-scraper-queues'
import { startTibiaDataWorkerPool } from './tibia-data/pool'
import { startTibiaOfficialWorkerPool } from './tibia-official/pool'
import { startTibiaWikiWorkerPool } from './tibia-wiki/pool'

export type EmqWorkerRunner = {
  promise: Promise<void>
}

/**
 * Bootstraps elephantmq workers: tibia-official, aggregation, tibia-data, tibia-wiki.
 * One shared `pg.Pool` backs every `Queue` / `Worker`.
 */
export async function bootstrapWorkers(
  databaseUrl: string,
  options: { workerPgPool?: Pool } = {},
): Promise<EmqWorkerRunner[]> {
  const sharedPgPool = options.workerPgPool ?? createSharedWorkerPgPool(databaseUrl)

  const clientOpts = emqConnectionOpts(sharedPgPool)
  const producerQueues: Record<string, Queue> = {
    [bazaarQueueName]: new Queue(bazaarQueueName, clientOpts),
    [aggregationQueueName]: new Queue(aggregationQueueName, clientOpts),
    [tibiaDataQueueName]: new Queue(tibiaDataQueueName, clientOpts),
    [tibiaWikiQueueName]: new Queue(tibiaWikiQueueName, clientOpts),
  }
  await Promise.all(Object.values(producerQueues).map((q) => q.waitUntilReady()))

  const addJob = createEnqueueJob(producerQueues)
  const db = createDb(databaseUrl)

  const tibiaOfficial = await startTibiaOfficialWorkerPool({
    databaseUrl,
    db,
    sharedPgPool,
    addJob,
  })
  const aggregation = await startAggregationWorkerPool({
    databaseUrl,
    db,
    sharedPgPool,
    addJob,
  })
  const tibiaData = await startTibiaDataWorkerPool({
    databaseUrl,
    db,
    sharedPgPool,
  })
  const tibiaWiki = await startTibiaWikiWorkerPool({
    sharedPgPool,
  })

  await logEmqRuntimeQueueSnapshot({
    databaseUrl,
    queues: producerQueues,
  })

  return [
    { promise: tibiaOfficial.promise },
    { promise: aggregation.promise },
    { promise: tibiaData.promise },
    { promise: tibiaWiki.promise },
  ]
}
