import {
  TIBIA_BOSS_CHANCES_FETCH_CRON_UTC,
  type DomainScheduleCron,
  type TibiaDataDomainId,
} from '@tibia-true-face/shared'

const hourly: DomainScheduleCron = {
  kind: 'cron',
  expression: '0 * * * *',
  timeZone: 'UTC',
}

const daily: DomainScheduleCron = {
  kind: 'cron',
  expression: '0 0 * * *',
  timeZone: 'UTC',
}

/**
 * Kill-stats / boss-chances: same instant as {@link TIBIA_BOSS_CHANCES_FETCH_CRON_UTC} /
 * {@link nextBossChancesFetchUtcMs} in `@tibia-true-face/shared` `tibiaDailySchedule`.
 */
const killStatisticsSchedule: DomainScheduleCron = {
  kind: 'cron',
  expression: TIBIA_BOSS_CHANCES_FETCH_CRON_UTC,
  timeZone: 'UTC',
}

/** Cron per domain; reschedule workers use this map with `nextRunUtcMsFromDomainSchedule`. */
export const tibiaDataDomainSchedules: Record<TibiaDataDomainId, DomainScheduleCron> = {
  boostablebosses: daily,
  character: hourly,
  creature: daily,
  fansite: daily,
  guild: daily,
  house: daily,
  killstatistics: killStatisticsSchedule,
  news: hourly,
  spell: daily,
  world: { kind: 'cron', expression: '*/30 * * * *', timeZone: 'UTC' },
}
