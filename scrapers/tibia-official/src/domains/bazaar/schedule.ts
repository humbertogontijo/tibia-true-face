import type { DomainScheduleCron } from '@tibia-true-face/shared'

/**
 * List/detail cron expression matches default bazaar POLL `RepeatOptions.every` in the worker
 * (`workerAppConfig.bazaar.poll.repeatEveryMs`, typically 5 minutes). Repeat cadence is configured
 * via elephantmq `JobScheduler` (`every` ms), not this type alone.
 */
export const tibiaOfficialBazaarSchedule: DomainScheduleCron = {
  kind: 'cron',
  expression: '*/5 * * * *',
  timeZone: 'UTC',
}
