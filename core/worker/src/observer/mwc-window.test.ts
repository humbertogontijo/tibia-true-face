import { describe, expect, it } from 'bun:test'
import { detectMwcBoot } from './mwc-window'

const ssMs = Date.parse('2026-10-01T08:00:00.000Z')
const minBootAfterSsMs = 2 * 60 * 1000
const at = (iso: string) => new Date(iso)

describe('detectMwcBoot', () => {
  it('treats the first in-cycle poll as baseline even when ids rose since last cycle', () => {
    expect(
      detectMwcBoot({
        ssMs,
        minBootAfterSsMs,
        prevMax: 1_124_639,
        previousPollAt: at('2026-08-03T08:05:07.396Z'),
        maxNotificationId: 1_163_648,
        observedAt: at('2026-10-01T08:00:06.863Z'),
      }),
    ).toBeNull()
  })

  it('treats a missing previous poll as baseline', () => {
    expect(
      detectMwcBoot({
        ssMs,
        minBootAfterSsMs,
        prevMax: 0,
        previousPollAt: null,
        maxNotificationId: 10,
        observedAt: at('2026-10-01T08:05:00.000Z'),
      }),
    ).toBeNull()
  })

  it('ignores rises before the minimum boot delay', () => {
    expect(
      detectMwcBoot({
        ssMs,
        minBootAfterSsMs,
        prevMax: 100,
        previousPollAt: at('2026-10-01T08:00:06.000Z'),
        maxNotificationId: 105,
        observedAt: at('2026-10-01T08:00:11.000Z'),
      }),
    ).toBeNull()
  })

  it('returns the midpoint for an in-cycle rise after the minimum delay', () => {
    expect(
      detectMwcBoot({
        ssMs,
        minBootAfterSsMs,
        prevMax: 100,
        previousPollAt: at('2026-10-01T08:04:30.000Z'),
        maxNotificationId: 109,
        observedAt: at('2026-10-01T08:04:35.000Z'),
      })?.toISOString(),
    ).toBe('2026-10-01T08:04:32.500Z')
  })

  it('returns null when ids did not rise', () => {
    expect(
      detectMwcBoot({
        ssMs,
        minBootAfterSsMs,
        prevMax: 100,
        previousPollAt: at('2026-10-01T08:04:30.000Z'),
        maxNotificationId: 100,
        observedAt: at('2026-10-01T08:04:35.000Z'),
      }),
    ).toBeNull()
  })
})
