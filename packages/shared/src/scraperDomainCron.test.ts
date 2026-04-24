import { describe, expect, test } from 'bun:test'
import { nextRunDateFromDomainSchedule } from './scraperDomainCron'

describe('nextRunDateFromDomainSchedule', () => {
  test('returns a date after `from` for daily UTC cron', () => {
    const from = new Date('2026-01-10T00:00:00.000Z')
    const next = nextRunDateFromDomainSchedule(
      { kind: 'cron', expression: '15 1 * * *', timeZone: 'UTC' },
      from,
    )
    expect(next.getTime()).toBeGreaterThan(from.getTime())
    expect(next.getUTCHours()).toBe(1)
    expect(next.getUTCMinutes()).toBe(15)
  })
})
