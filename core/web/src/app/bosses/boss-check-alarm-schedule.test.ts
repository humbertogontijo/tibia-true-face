import { describe, expect, it } from 'bun:test'
import { listDueBossCheckAlarms } from './boss-check-alarm-schedule'

describe('listDueBossCheckAlarms', () => {
  const bootTime = { hour: 10, minute: 0, second: 0 }

  it('returns hive when now is within grace after a 15-minute check', () => {
    const anchor = new Date('2026-07-01T10:00:00')
    const nowMs = anchor.getTime() + 30_000
    const due = listDueBossCheckAlarms(
      bootTime,
      new Set(['hive']),
      new Set(),
      nowMs,
    )
    expect(due.some((a) => a.bossId === 'hive' && a.atMs === anchor.getTime())).toBe(true)
  })

  it('does not return checks outside the grace window', () => {
    const anchor = new Date('2026-07-01T10:00:00')
    const nowMs = anchor.getTime() + 5 * 60_000
    const due = listDueBossCheckAlarms(
      bootTime,
      new Set(['hive']),
      new Set(),
      nowMs,
    )
    expect(due.some((a) => a.bossId === 'hive' && a.atMs === anchor.getTime())).toBe(false)
  })
})
