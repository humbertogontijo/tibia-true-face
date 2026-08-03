import {
  TIBIA_BOSS_CHANCES_FETCH_CRON_UTC,
  TIBIA_DATA_DOMAIN_IDS,
  TIBIA_GAME_TIMEZONE,
  type DomainScheduleCron,
  type TibiaDataDomainId,
} from '@tibia-true-face/shared'
import { tibiaDataDomainSchedules } from '@tibia-true-face/tibia-data'
import type { DeduplicationOptions, JobsOptions } from 'elephantmq'
import {
  tibiaOfficialJobPriority,
  tibiaOfficialQueueName,
  tibiaOfficialSharedJobOpts,
  tibiaOfficialTaskIdentifiers,
  bazaarPollDeduplication,
} from '@tibia-true-face/emq-enqueue'
import {
  aggregationQueueName,
  aggregationSharedJobOpts,
  pointStatsTaskIdentifiers,
  rarityCatalogTaskIdentifiers,
} from '../aggregation-queue'
import {
  killStatisticsJobPriority,
  killStatisticsQueueName,
  killStatisticsSharedJobOpts,
  killStatisticsTaskIdentifiers,
} from '../kill-statistics-queue'
import {
  observerPlanJobOpts,
  observerQueueName,
  observerTaskIdentifiers,
} from '../observer-queue'

/** Daily at server save (10:00) in the Tibia game timezone. */
export const OBSERVER_MWC_SS_CRON = '0 10 * * *' as const
export const OBSERVER_MWC_SS_SCHEDULER_ID = 'observer_mwc_ss_cron' as const
import {
  tibiaDataJobPriority,
  tibiaDataQueueName,
  tibiaDataSharedJobOpts,
  tibiaDataTaskId,
} from '../tibia-scraper-queues'

type EmqJobSchedulerTemplateBase = {
  task: string
  /** Passed to {@link import('elephantmq').JobScheduler} `upsertJobScheduler` `templateId`. */
  identifier: string
  /** Optional elephantmq deduplication (use `keepLastIfActive`, not `replace`, on schedulers). */
  deduplication?: DeduplicationOptions
  /** IANA tz for cron/`every` (default UTC in {@link registerJobSchedulers}). */
  tz?: string
  options: {
    backfillPeriod?: number
    queueName: string
    /** Maps to elephantmq repeatable job `attempts`. */
    maxAttempts?: number
    priority?: number
    backoff?: JobsOptions['backoff']
  }
}

/**
 * Repeatable scheduler row → {@link import('elephantmq').JobScheduler} `upsertJobScheduler`.
 * Branches mirror elephantmq repeat input: cron `pattern` vs fixed `every` (ms).
 */
export type EmqJobSchedulerTemplate =
  | (EmqJobSchedulerTemplateBase & {
      /** `RepeatOptions.pattern` (cron). */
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
      maxAttempts: tibiaDataSharedJobOpts.maxAttempts,
      priority: tibiaDataJobPriority.DEFAULT,
    },
  }))
}

type AggregationSchedulerConfigInput = {
  rarityCatalog: { intervalHours: number; skip: boolean }
  pointStats: { intervalHours: number; skip: boolean }
}

const aggregationRebuildDeduplication = {
  id: 'aggregation_rebuild',
  keepLastIfActive: true,
} as const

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
      deduplication: aggregationRebuildDeduplication,
      options: {
        backfillPeriod: 0,
        queueName: aggregationQueueName,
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
      deduplication: aggregationRebuildDeduplication,
      options: {
        backfillPeriod: 0,
        queueName: aggregationQueueName,
        maxAttempts: aggregationSharedJobOpts.maxAttempts,
      },
    })
  }
  return items
}

/**
 * UTC cron for bazaar POLL from {@link workerAppConfig.bazaar.poll.repeatEveryMs}
 * (minute granularity, min 1 minute). Uses `pattern` like other schedulers — elephantmq
 * `every` pre-advance has been unreliable for this queue while cron iterations work.
 */
export function bazaarPollCronPattern(repeatEveryMs: number): string {
  const ms = Math.max(60_000, Math.floor(repeatEveryMs))
  const minutes = Math.max(1, Math.floor(ms / 60_000))
  if (minutes >= 60) {
    const hours = Math.max(1, Math.round(ms / 3_600_000))
    return `0 */${hours} * * *`
  }
  return `*/${minutes} * * * *`
}

/** Bazaar POLL repeatable row (cron, aligned with worker `poll.repeatEveryMs`). */
export function buildBazaarPollSchedulerTemplate(
  repeatEveryMs: number,
): EmqJobSchedulerTemplate {
  return {
    task: tibiaOfficialTaskIdentifiers.bazaar.POLL,
    pattern: bazaarPollCronPattern(repeatEveryMs),
    identifier: 'bazaar_poll_cron',
    deduplication: bazaarPollDeduplication,
    options: {
      backfillPeriod: 0,
      queueName: tibiaOfficialQueueName,
      maxAttempts: tibiaOfficialSharedJobOpts.maxAttempts,
      priority: tibiaOfficialJobPriority.bazaar.POLL,
    },
  }
}

/** Boss chances / tibiamaps kill-stats ingest on the `kill_statistics` queue. */
export function buildBossChancesSchedulerTemplate(): EmqJobSchedulerTemplate {
  return {
    task: killStatisticsTaskIdentifiers.REBUILD,
    pattern: TIBIA_BOSS_CHANCES_FETCH_CRON_UTC,
    identifier: 'kill_statistics_rebuild_cron',
    options: {
      backfillPeriod: 0,
      queueName: killStatisticsQueueName,
      maxAttempts: killStatisticsSharedJobOpts.maxAttempts,
      priority: killStatisticsJobPriority.REBUILD,
    },
  }
}

/**
 * Tibia Observer MWC plan — daily at server save; fans out per-world poll jobs
 * that self-continue with adaptive backoff until boot or SS window ends.
 */
export function buildObserverMwcSchedulerTemplate(): EmqJobSchedulerTemplate {
  return {
    task: observerTaskIdentifiers.MWC_PLAN,
    pattern: OBSERVER_MWC_SS_CRON,
    tz: TIBIA_GAME_TIMEZONE,
    identifier: OBSERVER_MWC_SS_SCHEDULER_ID,
    options: {
      backfillPeriod: 0,
      queueName: observerQueueName,
      maxAttempts: observerPlanJobOpts.maxAttempts,
      backoff: observerPlanJobOpts.backoff,
    },
  }
}

/** Every 5 minutes: raid rules / /Raids poll + daily boosts refresh. */
export const OBSERVER_RAIDS_CRON = '*/5 * * * *' as const
export const OBSERVER_RAIDS_SCHEDULER_ID = 'observer_raids_plan_cron' as const

export function buildObserverRaidsSchedulerTemplate(): EmqJobSchedulerTemplate {
  return {
    task: observerTaskIdentifiers.RAIDS_PLAN,
    pattern: OBSERVER_RAIDS_CRON,
    identifier: OBSERVER_RAIDS_SCHEDULER_ID,
    options: {
      backfillPeriod: 0,
      queueName: observerQueueName,
      maxAttempts: observerPlanJobOpts.maxAttempts,
      backoff: observerPlanJobOpts.backoff,
    },
  }
}
