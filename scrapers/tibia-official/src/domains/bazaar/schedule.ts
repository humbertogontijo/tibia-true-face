import type { DomainScheduleCron } from '@tibia-true-face/shared'

/**
 * List/detail polling interval matches `BAZAAR_POLL_INTERVAL_MINUTES` in the API
 * (5 minutes). `bazaar_poll` still reschedules via interval in code; this cron models the domain cadence.
 */
export const tibiaOfficialBazaarSchedule: DomainScheduleCron = {
  kind: 'cron',
  expression: '*/5 * * * *',
  timeZone: 'UTC',
}
