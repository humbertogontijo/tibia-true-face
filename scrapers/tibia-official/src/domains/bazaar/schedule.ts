import type { DomainScheduleCron } from '@tibia-true-face/shared'

/**
 * List/detail polling interval matches `BAZAAR_POLL_INTERVAL_MINUTES` in the worker
 * (5 minutes). Repeat cadence is configured via elephantmq `JobScheduler` (`every` ms), not this type.
 */
export const tibiaOfficialBazaarSchedule: DomainScheduleCron = {
  kind: 'cron',
  expression: '*/5 * * * *',
  timeZone: 'UTC',
}
