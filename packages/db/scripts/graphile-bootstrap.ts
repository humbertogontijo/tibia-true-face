/**
 * Runs after Drizzle migrations: installs/updates `graphile_worker` schema and seeds
 * initial bazaar poll / past-poll / rarity jobs (replacing BullMQ boot-time `queue.add` calls).
 *
 * Idempotent: uses Graphile `job_key` so re-running is safe.
 */
import { makeWorkerUtils, runMigrations } from 'graphile-worker'
import { getDatabaseUrl } from '../src/databaseConfig'
import {
  bazaarJobPriority,
  bazaarQueueName,
  bazaarSharedJobOpts,
  bazaarTaskIdentifiers,
  bossChancesTaskIdentifiers,
  generationJobPriority,
  generationQueueName,
  generationSharedJobOpts,
  rarityCatalogQueueName,
  rarityCatalogTaskIdentifiers,
} from '@tibiagram/worker'

const connectionString = getDatabaseUrl()

await runMigrations({ connectionString })

const utils = await makeWorkerUtils({ connectionString })
try {
  await utils.addJob(
    bazaarTaskIdentifiers.POLL,
    {},
    {
      queueName: bazaarQueueName,
      jobKey: 'bazaar_poll_boot',
      priority: bazaarJobPriority.POLL,
      maxAttempts: bazaarSharedJobOpts.maxAttempts,
    },
  )

  await utils.addJob(
    bazaarTaskIdentifiers.PAST_POLL,
    {},
    {
      queueName: bazaarQueueName,
      jobKey: 'bazaar_past_poll_once',
      priority: bazaarJobPriority.PAST_POLL,
      maxAttempts: bazaarSharedJobOpts.maxAttempts,
    },
  )

  if (
    process.env.BAZAAR_SKIP_RARITY_CATALOG_REBUILD !== '1' &&
    process.env.BAZAAR_SKIP_RARITY_CATALOG_REBUILD !== 'true'
  ) {
    await utils.addJob(
      rarityCatalogTaskIdentifiers.REBUILD,
      {},
      {
        queueName: rarityCatalogQueueName,
        jobKey: 'rarity_catalog_rebuild_scheduler',
        maxAttempts: bazaarSharedJobOpts.maxAttempts,
      },
    )
  }

  if (
    process.env.BOSS_CHANCES_SKIP_BOOTSTRAP !== '1' &&
    process.env.BOSS_CHANCES_SKIP_BOOTSTRAP !== 'true'
  ) {
    await utils.addJob(
      bossChancesTaskIdentifiers.REBUILD,
      {},
      {
        queueName: generationQueueName,
        jobKey: 'boss_chances_rebuild_boot',
        priority: generationJobPriority.BOSS_CHANCES_REBUILD,
        maxAttempts: generationSharedJobOpts.maxAttempts,
      },
    )
  }

  console.log('[graphile-bootstrap] graphile_worker ready and seed jobs upserted.')
} finally {
  await utils.release()
}
