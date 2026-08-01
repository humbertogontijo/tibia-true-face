/**
 * Runs after Drizzle migrations: installs/updates elephantmq schema and seeds
 * tibia-official, kill-statistics, observer, aggregation, and Tibia Data jobs.
 *
 * Domain jobs: immediate `add` with deduplication keys so migrate-time one-offs do not
 * collide. Bazaar poll uses `keepLastIfActive` (shared with the cron scheduler).
 * **Recurring** scheduling comes from `JobScheduler` in each worker pool.
 */
import { getDatabaseUrl } from '@tibia-true-face/db'
import { TIBIA_DATA_DOMAIN_IDS } from '@tibia-true-face/shared'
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
  bazaarPollDeduplication,
} from '@tibia-true-face/emq-enqueue'
import {
  killStatisticsJobPriority,
  killStatisticsQueueName,
  killStatisticsSharedJobOpts,
  killStatisticsTaskIdentifiers,
} from '../src/kill-statistics-queue'
import {
  observerQueueName,
  observerSharedJobOpts,
  observerTaskIdentifiers,
} from '../src/observer-queue'
import { workerAppConfig } from '../src/emq/config'
import { readEmqSchema } from '../src/emq/emq'
import { enqueueOnQueues } from '../src/emq/enqueue-job'
import {
  tibiaDataJobPriority,
  tibiaDataQueueName,
  tibiaDataSharedJobOpts,
  tibiaDataTaskId,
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
  [killStatisticsQueueName]: new Queue(killStatisticsQueueName, clientOpts),
  [observerQueueName]: new Queue(observerQueueName, clientOpts),
  [aggregationQueueName]: new Queue(aggregationQueueName, clientOpts),
  [tibiaDataQueueName]: new Queue(tibiaDataQueueName, clientOpts),
} as const

await Promise.all(Object.values(queues).map((q) => q.waitUntilReady()))

try {
  if (workerAppConfig.bazaar.skipScrape) {
    console.log('[emq-bootstrap] skip bazaar poll/past_poll (BAZAAR_SKIP_SCRAPE)')
  } else {
    await enqueueOnQueues(queues, tibiaOfficialTaskIdentifiers.bazaar.POLL, {}, {
      queueName: tibiaOfficialQueueName,
      jobKey: bazaarPollDeduplication.id,
      jobKeyMode: 'keep_last_if_active',
      priority: tibiaOfficialJobPriority.bazaar.POLL,
      maxAttempts: tibiaOfficialSharedJobOpts.maxAttempts,
    })

    await enqueueOnQueues(queues, tibiaOfficialTaskIdentifiers.bazaar.PAST_POLL, {}, {
      queueName: tibiaOfficialQueueName,
      jobKey: 'bazaar_past_poll_once',
      priority: tibiaOfficialJobPriority.bazaar.PAST_POLL,
      maxAttempts: tibiaOfficialSharedJobOpts.maxAttempts,
    })
  }

  if (!workerAppConfig.rarityCatalog.skip) {
    await enqueueOnQueues(queues, rarityCatalogTaskIdentifiers.REBUILD, {}, {
      queueName: aggregationQueueName,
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
    if (workerAppConfig.bossChances.archiveBackfill) {
      await enqueueOnQueues(
        queues,
        killStatisticsTaskIdentifiers.ARCHIVE_BACKFILL,
        {},
        {
          queueName: killStatisticsQueueName,
          jobKey: 'bazaar_kill_statistics_archive',
          jobKeyMode: 'replace',
          priority: killStatisticsJobPriority.ARCHIVE_BACKFILL,
          maxAttempts: killStatisticsSharedJobOpts.maxAttempts,
          // Stagger so boot HTTP/other workers settle first.
          runAt: new Date(Date.now() + 15_000),
        },
      )
      console.log(
        `[emq-bootstrap] enqueued ${killStatisticsTaskIdentifiers.ARCHIVE_BACKFILL} (cooperative archive backfill)`,
      )
    } else {
      console.log(
        '[emq-bootstrap] skip archive backfill (BOSS_CHANCES_SKIP_ARCHIVE_BACKFILL)',
      )
    }

    await enqueueOnQueues(queues, killStatisticsTaskIdentifiers.REBUILD, {}, {
      queueName: killStatisticsQueueName,
      jobKey: 'bazaar_kill_statistics_bootstrap',
      jobKeyMode: 'replace',
      priority: killStatisticsJobPriority.REBUILD,
      maxAttempts: killStatisticsSharedJobOpts.maxAttempts,
      runAt: new Date(),
    })
    console.log(
      `[emq-bootstrap] enqueued ${killStatisticsTaskIdentifiers.REBUILD} (bootstrap, immediate)`,
    )
  } else {
    console.log('[emq-bootstrap] skip kill_statistics (BOSS_CHANCES_SKIP_BOOTSTRAP)')
  }

  if (!workerAppConfig.observer.skipBootstrap) {
    await enqueueOnQueues(queues, observerTaskIdentifiers.MWC_SYNC, {}, {
      queueName: observerQueueName,
      jobKey: 'observer_mwc_sync_bootstrap',
      jobKeyMode: 'replace',
      maxAttempts: observerSharedJobOpts.maxAttempts,
      runAt: new Date(),
    })
    console.log(
      `[emq-bootstrap] enqueued ${observerTaskIdentifiers.MWC_SYNC} (bootstrap, immediate)`,
    )
  } else {
    console.log('[emq-bootstrap] skip observer_mwc_sync (OBSERVER_MWC_SKIP_BOOTSTRAP)')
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

  console.log('[emq-bootstrap] elephantmq schema ready and seed jobs upserted.')
} finally {
  await pool.end()
}
