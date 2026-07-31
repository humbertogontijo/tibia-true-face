import { describe, expect, it } from 'bun:test'
import { zonedLocalToUtcMs } from '@tibia-true-face/shared'
import { browserTimeZone } from '@/lib/browser-time-zone'
import { listDueBossCheckAlarms } from './boss-check-alarm-schedule'

describe('listDueBossCheckAlarms', () => {
  const bootTime = { hour: 10, minute: 0, second: 0 }
  const timeZone = browserTimeZone()

  it('returns hive when now is within grace after a 15-minute check', () => {
    const anchorMs = zonedLocalToUtcMs(
      { year: 2026, month: 7, day: 1 },
      10,
      0,
      0,
      timeZone,
    )
    const nowMs = anchorMs + 30_000
    const due = listDueBossCheckAlarms(
      bootTime,
      new Set(['hive']),
      new Set(),
      nowMs,
    )
    expect(due.some((a) => a.bossId === 'hive' && a.atMs === anchorMs)).toBe(true)
  })

  it('does not return checks outside the grace window', () => {
    const anchorMs = zonedLocalToUtcMs(
      { year: 2026, month: 7, day: 1 },
      10,
      0,
      0,
      timeZone,
    )
    const nowMs = anchorMs + 5 * 60_000
    const due = listDueBossCheckAlarms(
      bootTime,
      new Set(['hive']),
      new Set(),
      nowMs,
    )
    expect(due.some((a) => a.bossId === 'hive' && a.atMs === anchorMs)).toBe(false)
  })
})
