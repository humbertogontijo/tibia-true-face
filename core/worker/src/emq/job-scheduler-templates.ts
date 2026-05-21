import {
  TIBIA_BOSS_CHANCES_FETCH_CRON_UTC,
  TIBIA_DATA_DOMAIN_IDS,
  TIBIA_WIKI_DOMAIN_IDS,
  type DomainScheduleCron,
  type TibiaDataDomainId,
  type TibiaWikiDomainId,
} from '@tibia-true-face/shared'
import { tibiaDataDomainSchedules } from '@tibia-true-face/tibia-data'
import { tibiaWikiDomainSchedules } from '@tibia-true-face/tibia-wiki'
import {
  tibiaOfficialJobPriority,
  tibiaOfficialQueueName,
  tibiaOfficialSharedJobOpts,
  tibiaOfficialTaskIdentifiers,
} from '@tibia-true-face/emq-enqueue'
import {
  aggregationQueueName,
  aggregationSharedJobOpts,
  pointStatsTaskIdentifiers,
  rarityCatalogTaskIdentifiers,
} from '../aggregation-queue'
import {
  tibiaDataJobPriority,
  tibiaDataQueueName,
  tibiaDataSharedJobOpts,
  tibiaDataTaskId,
  tibiaWikiJobPriority,
  tibiaWikiQueueName,
  tibiaWikiSharedJobOpts,
  tibiaWikiTaskId,
} from '../tibia-scraper-queues'

type EmqJobSchedulerTemplateBase = {
  task: string
  /** Passed to {@link import('elephantmq').JobScheduler} `upsertJobScheduler` `templateId`. */
  identifier: string
  options: {
    backfillPeriod?: number
    queueName: string
    jobKey?: string
    jobKeyMode?: 'replace'
    /** Maps to elephantmq repeatable job `attempts`. */
    maxAttempts?: number
    priority?: number
  }
}

/**
 * Repeatable scheduler row → {@link import('elephantmq').JobScheduler} `upsertJobScheduler`.
 * Branches mirror elephantmq repeat input: cron `pattern` vs fixed `every` (ms).
 */
export type EmqJobSchedulerTemplate =
  | (EmqJobSchedulerTemplateBase & {
      /** `RepeatOptions.pattern` (cron, UTC). */
      pattern: string
    })
  | (EmqJobSchedulerTemplateBase & {
      /** `RepeatOptions.every` in milliseconds. */
      every: number
    })

function utcCronPattern(schedule: DomainScheduleCron): string {
  if (schedule.timeZone !== 'UTC') {
    throw new Error(
      `Cron schedules here only support UTC; domain uses ${schedule.timeZone}`,
    )
  }
  return schedule.expression
}

function tibiaDataSchedulerPattern(domain: TibiaDataDomainId): string {
  return utcCronPattern(tibiaDataDomainSchedules[domain])
}

export function buildTibiaDataSchedulerTemplates(): EmqJobSchedulerTemplate[] {
  const domains = TIBIA_DATA_DOMAIN_IDS.filter((d) => d !== 'killstatistics')
  return domains.map((domain) => ({
    task: tibiaDataTaskId(domain),
    pattern: tibiaDataSchedulerPattern(domain),
    identifier: `tibia_data_${domain}_cron`,
    options: {
      backfillPeriod: 0,
      queueName: tibiaDataQueueName,
      jobKey: `tibia_data_${domain}_schedule`,
      jobKeyMode: 'replace' as const,
      maxAttempts: tibiaDataSharedJobOpts.maxAttempts,
      priority: tibiaDataJobPriority.DEFAULT,
    },
  }))
}

export function buildTibiaWikiSchedulerTemplates(): EmqJobSchedulerTemplate[] {
  return TIBIA_WIKI_DOMAIN_IDS.map((domain: TibiaWikiDomainId) => ({
    task: tibiaWikiTaskId(domain),
    pattern: utcCronPattern(tibiaWikiDomainSchedules[domain]),
    identifier: `tibia_wiki_${domain}_cron`,
    options: {
      backfillPeriod: 0,
      queueName: tibiaWikiQueueName,
      jobKey: `tibia_wiki_${domain}_schedule`,
      jobKeyMode: 'replace' as const,
      maxAttempts: tibiaWikiSharedJobOpts.maxAttempts,
      priority: tibiaWikiJobPriority.DOMAIN,
    },
  }))
}

type AggregationSchedulerConfigInput = {
  rarityCatalog: { intervalHours: number; skip: boolean }
  pointStats: { intervalHours: number; skip: boolean }
}

export function buildAggregationSchedulerTemplates(
  config: AggregationSchedulerConfigInput,
): EmqJobSchedulerTemplate[] {
  const items: EmqJobSchedulerTemplate[] = []
  if (!config.rarityCatalog.skip) {
    const h = Math.max(1, config.rarityCatalog.intervalHours)
    items.push({
      task: rarityCatalogTaskIdentifiers.REBUILD,
      pattern: `0 */${h} * * *`,
      identifier: 'rarity_catalog_rebuild_cron',
      options: {
        backfillPeriod: 0,
        queueName: aggregationQueueName,
        jobKey: 'rarity_catalog_rebuild_scheduler',
        jobKeyMode: 'replace' as const,
        maxAttempts: aggregationSharedJobOpts.maxAttempts,
      },
    })
  }
  if (!config.pointStats.skip) {
    const h = Math.max(1, config.pointStats.intervalHours)
    items.push({
      task: pointStatsTaskIdentifiers.REBUILD,
      pattern: `0 */${h} * * *`,
      identifier: 'point_stats_rebuild_cron',
      options: {
        backfillPeriod: 0,
        queueName: aggregationQueueName,
        jobKey: 'point_stats_rebuild_scheduler',
        jobKeyMode: 'replace' as const,
        maxAttempts: aggregationSharedJobOpts.maxAttempts,
      },
    })
  }
  return items
}

/** Bazaar POLL repeatable row using `every` ms (aligned with worker `poll.repeatEveryMs`). */
export function buildBazaarPollSchedulerTemplate(
  repeatEveryMs: number,
): EmqJobSchedulerTemplate {
  const every = Math.max(60_000, Math.floor(repeatEveryMs))
  return {
    task: tibiaOfficialTaskIdentifiers.bazaar.POLL,
    every,
    identifier: 'bazaar_poll_cron',
    options: {
      backfillPeriod: 0,
      queueName: tibiaOfficialQueueName,
      jobKey: 'bazaar_poll_scheduled',
      jobKeyMode: 'replace' as const,
      maxAttempts: tibiaOfficialSharedJobOpts.maxAttempts,
      priority: tibiaOfficialJobPriority.bazaar.POLL,
    },
  }
}

/** Boss chances / kill statistics crawl on the Tibia.com worker (`tibia_official` queue). */
export function buildBossChancesSchedulerTemplate(): EmqJobSchedulerTemplate {
  return {
    task: tibiaOfficialTaskIdentifiers.killStatistics.REBUILD,
    pattern: TIBIA_BOSS_CHANCES_FETCH_CRON_UTC,
    identifier: 'bazaar_kill_statistics_cron',
    options: {
      backfillPeriod: 0,
      queueName: tibiaOfficialQueueName,
      jobKey: 'bazaar_kill_statistics_schedule',
      jobKeyMode: 'replace' as const,
      maxAttempts: tibiaOfficialSharedJobOpts.maxAttempts,
      priority: tibiaOfficialJobPriority.killStatistics.REBUILD,
    },
  }
}
