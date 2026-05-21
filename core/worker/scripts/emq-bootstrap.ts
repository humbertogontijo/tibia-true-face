/**
 * Runs after Drizzle migrations: installs/updates elephantmq schema and seeds
 * tibia-official (`tibia_official` queue), aggregation, Tibia Data domains, and Tibia Wiki domain jobs.
 *
 * Domain / wiki jobs: immediate `add` with **distinct** deduplication keys from the JobScheduler
 * templates (`*_bootstrap`). Sharing the scheduler `jobKey` would replace the next repeatable row
 * with a one-off job (no `repeatJobKey`), so the first run after migrate would work and recurrence
 * would stop. **Recurring** scheduling comes from `JobScheduler` in each worker pool
 * (see `emq/register-job-schedulers.ts`).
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
  tibiaOfficialJobPriority,
  tibiaOfficialQueueName,
  tibiaOfficialSharedJobOpts,
  tibiaOfficialTaskIdentifiers,
} from '@tibia-true-face/emq-enqueue'
import { workerAppConfig } from '../src/emq/config'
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
  [tibiaOfficialQueueName]: new Queue(tibiaOfficialQueueName, clientOpts),
  [aggregationQueueName]: new Queue(aggregationQueueName, clientOpts),
  [tibiaDataQueueName]: new Queue(tibiaDataQueueName, clientOpts),
  [tibiaWikiQueueName]: new Queue(tibiaWikiQueueName, clientOpts),
} as const

await Promise.all(Object.values(queues).map((q) => q.waitUntilReady()))

try {
  await enqueueOnQueues(queues, tibiaOfficialTaskIdentifiers.bazaar.POLL, {}, {
    queueName: tibiaOfficialQueueName,
    jobKey: 'bazaar_poll_bootstrap',
    jobKeyMode: 'replace',
    priority: tibiaOfficialJobPriority.bazaar.POLL,
    maxAttempts: tibiaOfficialSharedJobOpts.maxAttempts,
  })

  await enqueueOnQueues(queues, tibiaOfficialTaskIdentifiers.bazaar.PAST_POLL, {}, {
    queueName: tibiaOfficialQueueName,
    jobKey: 'bazaar_past_poll_once',
    priority: tibiaOfficialJobPriority.bazaar.PAST_POLL,
    maxAttempts: tibiaOfficialSharedJobOpts.maxAttempts,
  })

  if (!workerAppConfig.rarityCatalog.skip) {
    await enqueueOnQueues(queues, rarityCatalogTaskIdentifiers.REBUILD, {}, {
      queueName: aggregationQueueName,
      /** Distinct from repeatable scheduler `jobKey` so this one-off run is not deduped away. */
      jobKey: 'rarity_catalog_rebuild_bootstrap',
      jobKeyMode: 'replace',
      runAt: new Date(),
      maxAttempts: aggregationSharedJobOpts.maxAttempts,
    })
    console.log('[emq-bootstrap] enqueued rarity_catalog_rebuild (bootstrap, immediate)')
  } else {
    console.log('[emq-bootstrap] skip rarity_catalog_rebuild (BAZAAR_SKIP_RARITY_CATALOG_REBUILD)')
  }

  if (!workerAppConfig.pointStats.skip) {
    await enqueueOnQueues(queues, pointStatsTaskIdentifiers.REBUILD, {}, {
      queueName: aggregationQueueName,
      jobKey: 'point_stats_rebuild_bootstrap',
      jobKeyMode: 'replace',
      runAt: new Date(),
      maxAttempts: aggregationSharedJobOpts.maxAttempts,
    })
    console.log('[emq-bootstrap] enqueued point_stats_rebuild (bootstrap, immediate)')
  } else {
    console.log('[emq-bootstrap] skip point_stats_rebuild (BAZAAR_SKIP_POINT_STATS_REBUILD)')
  }

  if (!workerAppConfig.bossChances.skipBootstrap) {
    await enqueueOnQueues(queues, tibiaOfficialTaskIdentifiers.killStatistics.REBUILD, {}, {
      queueName: tibiaOfficialQueueName,
      jobKey: 'bazaar_kill_statistics_bootstrap',
      jobKeyMode: 'replace',
      priority: tibiaOfficialJobPriority.killStatistics.REBUILD,
      maxAttempts: tibiaOfficialSharedJobOpts.maxAttempts,
      runAt: new Date(),
    })
    console.log(
      `[emq-bootstrap] enqueued ${tibiaOfficialTaskIdentifiers.killStatistics.REBUILD} (bootstrap, immediate)`,
    )
  } else {
    console.log('[emq-bootstrap] skip bazaar_kill_statistics (BOSS_CHANCES_SKIP_BOOTSTRAP)')
  }

  for (const d of TIBIA_DATA_DOMAIN_IDS) {
    if (d === 'killstatistics') {
      continue
    }
    await enqueueOnQueues(queues, tibiaDataTaskId(d), {}, {
      queueName: tibiaDataQueueName,
      jobKey: `tibia_data_${d}_bootstrap`,
      jobKeyMode: 'replace',
      priority: tibiaDataJobPriority.DEFAULT,
      maxAttempts: tibiaDataSharedJobOpts.maxAttempts,
      runAt: new Date(),
    })
  }

  for (const d of TIBIA_WIKI_DOMAIN_IDS) {
    await enqueueOnQueues(queues, tibiaWikiTaskId(d), {}, {
      queueName: tibiaWikiQueueName,
      jobKey: `tibia_wiki_${d}_bootstrap`,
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
