/**
 * Runs after Drizzle migrations: installs/updates `graphile_worker` schema and seeds
 * bazaar, Tibia Data domains, and Tibia Wiki domain jobs.
 */
import { makeWorkerUtils, runMigrations } from 'graphile-worker'
import { getDatabaseUrl } from '../src/databaseConfig'
import { tibiaDataDomainSchedules } from '@tibiagram/tibia-data'
import { tibiaWikiDomainSchedules } from '@tibiagram/tibia-wiki'
import {
  TIBIA_DATA_DOMAIN_IDS,
  TIBIA_WIKI_DOMAIN_IDS,
  nextBossChancesFetchUtcMs,
  nextRunUtcMsFromDomainSchedule,
} from '@tibiagram/shared'
import {
  bazaarJobPriority,
  bazaarQueueName,
  bazaarSharedJobOpts,
  bazaarTaskIdentifiers,
  rarityCatalogQueueName,
  rarityCatalogTaskIdentifiers,
  tibiaDataJobPriority,
  tibiaDataQueueName,
  tibiaDataSharedJobOpts,
  tibiaDataTaskId,
  tibiaWikiJobPriority,
  tibiaWikiQueueName,
  tibiaWikiSharedJobOpts,
  tibiaWikiTaskId,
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

  for (const d of TIBIA_DATA_DOMAIN_IDS) {
    if (
      d === 'killstatistics' &&
      (process.env.BOSS_CHANCES_SKIP_BOOTSTRAP === '1' ||
        process.env.BOSS_CHANCES_SKIP_BOOTSTRAP === 'true')
    ) {
      continue
    }
    const runAt = new Date(
      d === 'killstatistics'
        ? nextBossChancesFetchUtcMs(Date.now())
        : nextRunUtcMsFromDomainSchedule(tibiaDataDomainSchedules[d], Date.now()),
    )
    await utils.addJob(
      tibiaDataTaskId(d),
      {},
      {
        queueName: tibiaDataQueueName,
        jobKey: `tibia_data_${d}_boot`,
        priority:
          d === 'killstatistics'
            ? tibiaDataJobPriority.KILL_STATISTICS
            : tibiaDataJobPriority.DEFAULT,
        maxAttempts: tibiaDataSharedJobOpts.maxAttempts,
        runAt,
      },
    )
  }

  for (const d of TIBIA_WIKI_DOMAIN_IDS) {
    const runAt = new Date(
      nextRunUtcMsFromDomainSchedule(tibiaWikiDomainSchedules[d], Date.now()),
    )
    await utils.addJob(
      tibiaWikiTaskId(d),
      {},
      {
        queueName: tibiaWikiQueueName,
        jobKey: `tibia_wiki_${d}_boot`,
        priority: tibiaWikiJobPriority.DOMAIN,
        maxAttempts: tibiaWikiSharedJobOpts.maxAttempts,
        runAt,
      },
    )
  }

  console.log('[graphile-bootstrap] graphile_worker ready and seed jobs upserted.')
} finally {
  await utils.release()
}
