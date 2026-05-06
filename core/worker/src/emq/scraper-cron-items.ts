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
  bazaarJobPriority,
  bazaarQueueName,
  bazaarSharedJobOpts,
  bazaarTaskIdentifiers,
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

type ScraperCronItemBase = {
  task: string
  identifier: string
  options: {
    backfillPeriod?: number
    queueName: string
    jobKey?: string
    jobKeyMode?: 'replace'
    maxAttempts?: number
    priority?: number
  }
}

/** Cron / repeat row for elephantmq {@link registerEmqCronSchedulers} (was Graphile `CronItem`). */
export type ScraperCronItem =
  | (ScraperCronItemBase & { match: string })
  | (ScraperCronItemBase & { repeatEveryMs: number })

function utcCronExpression(schedule: DomainScheduleCron): string {
  if (schedule.timeZone !== 'UTC') {
    throw new Error(
      `Cron schedules here only support UTC; domain uses ${schedule.timeZone}`,
    )
  }
  return schedule.expression
}

function tibiaDataCronMatch(domain: TibiaDataDomainId): string {
  if (domain === 'killstatistics') {
    return TIBIA_BOSS_CHANCES_FETCH_CRON_UTC
  }
  return utcCronExpression(tibiaDataDomainSchedules[domain])
}

export function buildTibiaDataCronItems(args: {
  skipKillstatistics: boolean
}): ScraperCronItem[] {
  const domains = TIBIA_DATA_DOMAIN_IDS.filter(
    (d) => d !== 'killstatistics' || !args.skipKillstatistics,
  )
  return domains.map((domain) => ({
    task: tibiaDataTaskId(domain),
    match: tibiaDataCronMatch(domain),
    identifier: `tibia_data_${domain}_cron`,
    options: {
      backfillPeriod: 0,
      queueName: tibiaDataQueueName,
      jobKey: `tibia_data_${domain}_schedule`,
      jobKeyMode: 'replace' as const,
      maxAttempts: tibiaDataSharedJobOpts.maxAttempts,
      priority:
        domain === 'killstatistics'
          ? tibiaDataJobPriority.KILL_STATISTICS
          : tibiaDataJobPriority.DEFAULT,
    },
  }))
}

export function buildTibiaWikiCronItems(): ScraperCronItem[] {
  return TIBIA_WIKI_DOMAIN_IDS.map((domain: TibiaWikiDomainId) => ({
    task: tibiaWikiTaskId(domain),
    match: utcCronExpression(tibiaWikiDomainSchedules[domain]),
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

type AggregationCronConfig = {
  rarityCatalog: { intervalHours: number; skip: boolean }
  pointStats: { intervalHours: number; skip: boolean }
}

export function buildAggregationMaintenanceCronItems(
  config: AggregationCronConfig,
): ScraperCronItem[] {
  const items: ScraperCronItem[] = []
  if (!config.rarityCatalog.skip) {
    const h = Math.max(1, config.rarityCatalog.intervalHours)
    items.push({
      task: rarityCatalogTaskIdentifiers.REBUILD,
      match: `0 */${h} * * *`,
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
      match: `0 */${h} * * *`,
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

export function buildBazaarPollCronItem(intervalMinutes: number): ScraperCronItem {
  const m = Math.max(1, Math.floor(intervalMinutes))
  return {
    task: bazaarTaskIdentifiers.POLL,
    repeatEveryMs: m * 60 * 1000,
    identifier: 'bazaar_poll_cron',
    options: {
      backfillPeriod: 0,
      queueName: bazaarQueueName,
      jobKey: 'bazaar_poll_scheduled',
      jobKeyMode: 'replace' as const,
      maxAttempts: bazaarSharedJobOpts.maxAttempts,
      priority: bazaarJobPriority.POLL,
    },
  }
}
