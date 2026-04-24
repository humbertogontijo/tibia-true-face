import type { DomainScheduleCron, TibiaDataDomainId } from '@tibiagram/shared'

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
 * Kill-stats / boss-chances: aligned with post–server-save Tibia.com update window (~01:15 UTC);
 * see {@link TIBIA_BOSS_CHANCES_FETCH_DELAY_AFTER_SERVER_SAVE_MS} in `@tibiagram/shared` `tibiaDailySchedule`.
 */
const killStatisticsSchedule: DomainScheduleCron = {
  kind: 'cron',
  expression: '15 1 * * *',
  timeZone: 'UTC',
}

/** Cron per domain; reschedule workers use this map with `nextRunUtcMsFromDomainSchedule`. */
export const tibiaDataDomainSchedules: Record<TibiaDataDomainId, DomainScheduleCron> = {
  boostablebosses: daily,
  character: hourly,
  creature: daily,
  fansite: daily,
  guild: daily,
  highscore: daily,
  house: daily,
  killstatistics: killStatisticsSchedule,
  news: hourly,
  spell: daily,
  world: { kind: 'cron', expression: '*/30 * * * *', timeZone: 'UTC' },
}
