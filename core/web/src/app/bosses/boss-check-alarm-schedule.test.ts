import { describe, expect, it } from 'bun:test'
import { zonedLocalToUtcMs } from '@tibia-true-face/shared'
import { browserTimeZone } from '@/lib/browser-time-zone'
import {
  listDueBossCheckAlarms,
  listSchedulableBossCheckAlarms,
} from './boss-check-alarm-schedule'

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

describe('listSchedulableBossCheckAlarms', () => {
  const bootTime = { hour: 10, minute: 0, second: 0 }
  const timeZone = browserTimeZone()

  it('includes at most one past catch-up check per boss while backgrounded', () => {
    const anchorMs = zonedLocalToUtcMs(
      { year: 2026, month: 7, day: 1 },
      10,
      0,
      0,
      timeZone,
    )
    // Hive every 15m; 20m after boot → past checks at 0 and 15, next at 30.
    const nowMs = anchorMs + 20 * 60_000
    const untilMs = nowMs + 60 * 60_000
    // Tab was hidden since just before the T+15 check.
    const catchUpFromMs = anchorMs + 14 * 60_000

    const past = listSchedulableBossCheckAlarms(
      bootTime,
      new Set(['hive']),
      new Set(),
      nowMs,
      untilMs,
      catchUpFromMs,
    ).filter((a) => a.atMs <= nowMs)

    expect(past).toHaveLength(1)
    expect(past[0]?.atMs).toBe(anchorMs + 15 * 60_000)
  })

  it('does not catch up past checks when not waking from background', () => {
    const anchorMs = zonedLocalToUtcMs(
      { year: 2026, month: 7, day: 1 },
      10,
      0,
      0,
      timeZone,
    )
    const nowMs = anchorMs + 20 * 60_000
    const untilMs = nowMs + 60 * 60_000

    const past = listSchedulableBossCheckAlarms(
      bootTime,
      new Set(['hive']),
      new Set(),
      nowMs,
      untilMs,
      null,
    ).filter((a) => a.atMs <= nowMs)

    expect(past).toHaveLength(0)
  })

  it('skips past checks that happened before the tab was hidden', () => {
    const anchorMs = zonedLocalToUtcMs(
      { year: 2026, month: 7, day: 1 },
      10,
      0,
      0,
      timeZone,
    )
    const nowMs = anchorMs + 20 * 60_000
    const untilMs = nowMs + 60 * 60_000
    // Brief alt-tab starting well after the T+15 check.
    const catchUpFromMs = anchorMs + 19 * 60_000

    const past = listSchedulableBossCheckAlarms(
      bootTime,
      new Set(['hive']),
      new Set(),
      nowMs,
      untilMs,
      catchUpFromMs,
    ).filter((a) => a.atMs <= nowMs)

    expect(past).toHaveLength(0)
  })
})
