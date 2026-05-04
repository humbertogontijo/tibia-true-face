import type { DomainScheduleCron, TibiaWikiDomainId } from '@tibia-true-face/shared'

/** Default: bi-hourly catalog refresh until per-domain fetch is split. */
const bihourly: DomainScheduleCron = {
  kind: 'cron',
  expression: '0 */2 * * *',
  timeZone: 'UTC',
}

export const tibiaWikiDomainSchedules: Record<TibiaWikiDomainId, DomainScheduleCron> = {
  achievement: bihourly,
  outfit: bihourly,
  quest: bihourly,
  item: bihourly,
  mount: bihourly,
  bestiary: bihourly,
  bosstiary: bihourly,
}
