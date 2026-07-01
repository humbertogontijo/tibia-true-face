import { describe, expect, it } from 'bun:test'
import { questSeasonality, toIsoDateOnly } from './questSeasonality'

describe('questSeasonality', () => {
  it('treats null time as always active', () => {
    expect(questSeasonality({ time: null, type: 'event' }).activeNow).toBe(true)
  })

  it('parses single-month range', () => {
    const now = new Date(Date.UTC(2026, 3, 20)) // April 20
    const r = questSeasonality(
      { time: 'April 16th–23rd', type: 'event' },
      now,
    )
    expect(r.activeNow).toBe(true)
    expect(toIsoDateOnly(r.availableUntil)).toBe('2026-04-23')
  })

  it('marks outside single-month range as inactive with next start', () => {
    const now = new Date(Date.UTC(2026, 2, 1)) // March 1
    const r = questSeasonality(
      { time: 'April 16th–23rd', type: 'event' },
      now,
    )
    expect(r.activeNow).toBe(false)
    expect(toIsoDateOnly(r.availableFrom)).toBe('2026-04-16')
  })

  it('parses cross-month range', () => {
    const now = new Date(Date.UTC(2026, 0, 20)) // Jan 20
    const r = questSeasonality(
      { time: 'January 14–February 12', type: 'event' },
      now,
    )
    expect(r.activeNow).toBe(true)
  })

  it('parses dual range (March and September)', () => {
    const now = new Date(Date.UTC(2026, 8, 18)) // Sep 18
    const r = questSeasonality(
      {
        time: 'March 15th–23rd and September 15th–23rd (+7 days of rewards)',
        type: 'event',
      },
      now,
    )
    expect(r.activeNow).toBe(true)
  })

  it('ignores duration-only time strings', () => {
    expect(
      questSeasonality({ time: '1hr+', type: 'Outfit quest, Achievement, Doomforging' }).activeNow,
    ).toBe(true)
  })
})
