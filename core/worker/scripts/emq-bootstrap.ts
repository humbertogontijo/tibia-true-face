/**
 * Runs after Drizzle migrations: installs/updates elephantmq schema and seeds
 * tibia-official (bazaar queue), aggregation, Tibia Data domains, and Tibia Wiki domain jobs.
 *
 * Domain / wiki jobs: immediate `add` with the same deduplication keys as repeatable schedulers
 * (`replace`) so each `db:migrate` triggers an immediate run. **Recurring** scheduling comes from
 * `JobScheduler` in each worker pool (see `emq/register-cron-schedulers.ts`), including bazaar poll (`every`).
 */
import { getDatabaseUrl } from '@tibia-true-face/db'
import { TIBIA_DATA_DOMAIN_IDS, TIBIA_WIKI_DOMAIN_IDS } from '@tibia-true-face/shared'
import { Queue } from 'elephantmq'
import { migrate } from 'elephantmq/migrate'
import { Pool } from 'pg'
import {
  aggregationQueueName,
  aggregationSharedJobOpts,
  pointStatsTaskIdentifiers,
  rarityCatalogTaskIdentifiers,
} from '../src/aggregation-queue'
import {
  bazaarJobPriority,
  bazaarQueueName,
  bazaarSharedJobOpts,
  bazaarTaskIdentifiers,
} from '@tibia-true-face/emq-enqueue'
import { bazaarWorkerConfig } from '../src/emq/config'
import { readEmqSchema } from '../src/emq/emq'
import { enqueueOnQueues } from '../src/emq/enqueue-job'
import {
  tibiaDataJobPriority,
  tibiaDataQueueName,
  tibiaDataSharedJobOpts,
  tibiaDataTaskId,
  tibiaWikiJobPriority,
  tibiaWikiQueueName,
  tibiaWikiSharedJobOpts,
  tibiaWikiTaskId,
} from '../src/tibia-scraper-queues'

const connectionString = getDatabaseUrl()
const schema = readEmqSchema()
const pool = new Pool({ connectionString })

await migrate(pool, schema)

const clientOpts = {
  connection: pool,
  schema,
  skipMigrations: true,
} as const

const queues = {
  [bazaarQueueName]: new Queue(bazaarQueueName, clientOpts),
  [aggregationQueueName]: new Queue(aggregationQueueName, clientOpts),
  [tibiaDataQueueName]: new Queue(tibiaDataQueueName, clientOpts),
  [tibiaWikiQueueName]: new Queue(tibiaWikiQueueName, clientOpts),
} as const

await Promise.all(Object.values(queues).map((q) => q.waitUntilReady()))

try {
  await enqueueOnQueues(queues, bazaarTaskIdentifiers.POLL, {}, {
    queueName: bazaarQueueName,
    jobKey: 'bazaar_poll_scheduled',
    jobKeyMode: 'replace',
    priority: bazaarJobPriority.POLL,
    maxAttempts: bazaarSharedJobOpts.maxAttempts,
  })

  await enqueueOnQueues(queues, bazaarTaskIdentifiers.PAST_POLL, {}, {
    queueName: bazaarQueueName,
    jobKey: 'bazaar_past_poll_once',
    priority: bazaarJobPriority.PAST_POLL,
    maxAttempts: bazaarSharedJobOpts.maxAttempts,
  })

  if (!bazaarWorkerConfig.rarityCatalog.skip) {
    await enqueueOnQueues(queues, rarityCatalogTaskIdentifiers.REBUILD, {}, {
      queueName: aggregationQueueName,
      jobKey: 'rarity_catalog_rebuild_scheduler',
      jobKeyMode: 'replace',
      runAt: new Date(),
      maxAttempts: aggregationSharedJobOpts.maxAttempts,
    })
  }

  if (!bazaarWorkerConfig.pointStats.skip) {
    await enqueueOnQueues(queues, pointStatsTaskIdentifiers.REBUILD, {}, {
      queueName: aggregationQueueName,
      jobKey: 'point_stats_rebuild_scheduler',
      jobKeyMode: 'replace',
      runAt: new Date(),
      maxAttempts: aggregationSharedJobOpts.maxAttempts,
    })
  }

  for (const d of TIBIA_DATA_DOMAIN_IDS) {
    if (d === 'killstatistics' && bazaarWorkerConfig.bossChances.skipBootstrap) {
      continue
    }
    await enqueueOnQueues(queues, tibiaDataTaskId(d), {}, {
      queueName: tibiaDataQueueName,
      jobKey: `tibia_data_${d}_schedule`,
      jobKeyMode: 'replace',
      priority:
        d === 'killstatistics'
          ? tibiaDataJobPriority.KILL_STATISTICS
          : tibiaDataJobPriority.DEFAULT,
      maxAttempts: tibiaDataSharedJobOpts.maxAttempts,
      runAt: new Date(),
    })
  }

  for (const d of TIBIA_WIKI_DOMAIN_IDS) {
    await enqueueOnQueues(queues, tibiaWikiTaskId(d), {}, {
      queueName: tibiaWikiQueueName,
      jobKey: `tibia_wiki_${d}_schedule`,
      jobKeyMode: 'replace',
      priority: tibiaWikiJobPriority.DOMAIN,
      maxAttempts: tibiaWikiSharedJobOpts.maxAttempts,
      runAt: new Date(),
    })
  }

  console.log('[emq-bootstrap] elephantmq schema ready and seed jobs upserted.')
} finally {
  await pool.end()
}
