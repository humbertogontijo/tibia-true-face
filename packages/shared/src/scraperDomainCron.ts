import { Cron } from 'croner'
import type { DomainScheduleCron } from './scraperDomain'

/**
 * Next UTC instant after `from` when the cron fires. Uses the same engine as
 * worker rescheduling (croner; IANA time zones).
 */
export function nextRunDateFromDomainSchedule(
  schedule: DomainScheduleCron,
  from: Date = new Date(),
): Date {
  const c = new Cron(schedule.expression, { timezone: schedule.timeZone })
  const n = c.nextRun(from)
  if (n == null) {
    throw new Error(`cron: no next run for expression ${schedule.expression} (tz ${schedule.timeZone})`)
  }
  return n
}

export function nextRunUtcMsFromDomainSchedule(
  schedule: DomainScheduleCron,
  fromMs: number = Date.now(),
): number {
  return nextRunDateFromDomainSchedule(schedule, new Date(fromMs)).getTime()
}
