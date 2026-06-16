import type { DomainScheduleCron } from '@tibia-true-face/shared'

/**
 * Default bazaar POLL cron (UTC). The worker maps `workerAppConfig.bazaar.poll.repeatEveryMs`
 * to a cron pattern on the elephantmq JobScheduler (typically every 5 minutes).
 */
export const tibiaOfficialBazaarSchedule: DomainScheduleCron = {
  kind: 'cron',
  expression: '*/5 * * * *',
  timeZone: 'UTC',
}
