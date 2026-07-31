import { describe, expect, test } from 'bun:test'
import {
  BOSS_CHECK_WAVE_BAR_COUNT,
  bossCheckPeakBarIndex,
  listFifteenMinuteTicks,
  resolveBossCheckWaveHover,
} from './boss-check-wave-player'

describe('listFifteenMinuteTicks', () => {
  test('returns marks every 15 minutes inside the window', () => {
    const start = Date.UTC(2026, 0, 1, 12, 10, 0)
    const end = start + 3 * 60 * 60_000 + 15 * 60_000
    const ticks = listFifteenMinuteTicks(start, end)
    expect(ticks.length).toBeGreaterThanOrEqual(12)
    for (let i = 1; i < ticks.length; i++) {
      expect(ticks[i]! - ticks[i - 1]!).toBe(15 * 60_000)
    }
    expect(ticks[0]).toBeGreaterThan(start)
    expect(ticks[ticks.length - 1]).toBeLessThan(end)
  })
})

describe('resolveBossCheckWaveHover', () => {
  test('snaps to the check time when scrubbing near a peak', () => {
    // Now is :00:30 — bar midpoint near a :15 check is ~:13/:14, not :15.
    const windowStartMs = Date.UTC(2026, 0, 1, 12, 0, 30)
    const windowEndMs = windowStartMs + 3 * 60 * 60_000
    const peakAtMs = Date.UTC(2026, 0, 1, 12, 15, 0)
    const barIndex = bossCheckPeakBarIndex(
      peakAtMs,
      windowStartMs,
      windowEndMs,
      BOSS_CHECK_WAVE_BAR_COUNT,
    )
    expect(barIndex).not.toBeNull()
    const x = (barIndex! + 0.25) / BOSS_CHECK_WAVE_BAR_COUNT
    const hover = resolveBossCheckWaveHover({
      x,
      windowStartMs,
      windowEndMs,
      barCount: BOSS_CHECK_WAVE_BAR_COUNT,
      peaks: [{ atMs: peakAtMs }],
    })
    expect(hover.atMs).toBe(peakAtMs)
    // Marker sits on the stamped bar, not the continuous schedule x.
    expect(hover.x).toBe((barIndex! + 0.5) / BOSS_CHECK_WAVE_BAR_COUNT)
  })

  test('away from peaks, scrub time follows the pointer (not bar midpoints)', () => {
    const windowStartMs = Date.UTC(2026, 0, 1, 12, 11, 0)
    const windowEndMs = windowStartMs + 3 * 60 * 60_000
    const x = 0.02
    const hover = resolveBossCheckWaveHover({
      x,
      windowStartMs,
      windowEndMs,
      barCount: BOSS_CHECK_WAVE_BAR_COUNT,
      peaks: [{ atMs: Date.UTC(2026, 0, 1, 12, 30, 0) }],
    })
    expect(hover.atMs).toBe(windowStartMs + x * (windowEndMs - windowStartMs))
    expect(hover.x).toBe(x)
  })
})
