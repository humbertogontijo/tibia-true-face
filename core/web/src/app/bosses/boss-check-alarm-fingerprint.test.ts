import { describe, expect, test } from 'bun:test'
import { composeFingerprintBars } from './boss-check-alarm-fingerprint'

describe('composeFingerprintBars', () => {
  test('paints a spike at each selected peak', () => {
    const fingerprint = new Float32Array([0.2, 1, 0.2])
    const empty = composeFingerprintBars({
      barCount: 32,
      windowStartMs: 0,
      windowEndMs: 3_600_000,
      peaks: [],
      fingerprint,
      alarmDurationMs: 2_000,
    })
    const one = composeFingerprintBars({
      barCount: 32,
      windowStartMs: 0,
      windowEndMs: 3_600_000,
      peaks: [{ atMs: 1_800_000 }],
      fingerprint,
      alarmDurationMs: 2_000,
    })
    const two = composeFingerprintBars({
      barCount: 32,
      windowStartMs: 0,
      windowEndMs: 3_600_000,
      peaks: [{ atMs: 900_000 }, { atMs: 1_800_000 }],
      fingerprint,
      alarmDurationMs: 2_000,
    })

    expect(empty.every((b) => !b.isPeak)).toBe(true)
    expect(one.filter((b) => b.isPeak).length).toBeGreaterThanOrEqual(1)
    expect(two.filter((b) => b.isPeak).length).toBeGreaterThan(
      one.filter((b) => b.isPeak).length,
    )
  })

  test('works without a fingerprint (placeholder)', () => {
    const bars = composeFingerprintBars({
      barCount: 16,
      windowStartMs: 0,
      windowEndMs: 16_000,
      peaks: [{ atMs: 8_000 }],
      fingerprint: null,
      alarmDurationMs: 1_000,
    })
    expect(bars.some((b) => b.isPeak)).toBe(true)
  })

  test('ambient skirt sits beside peaks, not across empty track', () => {
    const fingerprint = new Float32Array([1, 1])
    const bars = composeFingerprintBars({
      barCount: 40,
      windowStartMs: 0,
      windowEndMs: 40_000,
      peaks: [{ atMs: 20_000 }],
      fingerprint,
      alarmDurationMs: 1_000,
    })
    const peakIdx = bars.findIndex((b) => b.isPeak)
    expect(peakIdx).toBeGreaterThan(0)
    // Far from the peak: flat silence
    expect(bars[0]?.isPeak).toBe(false)
    expect(bars[0]?.height).toBeLessThanOrEqual(0.09)
    // Adjacent non-peak bar is taller than far silence (ambient skirt)
    const neighbor = bars[peakIdx - 1]
    expect(neighbor?.isPeak).toBe(false)
    expect(neighbor!.height).toBeGreaterThan(bars[0]!.height)
  })

  test('recent past peak lights only the first bar within 59s', () => {
    const fingerprint = new Float32Array([1, 1, 1])
    const now = 3_600_000
    const end = now + 3 * 3_600_000
    const at59 = composeFingerprintBars({
      barCount: 72,
      windowStartMs: now,
      windowEndMs: end,
      peaks: [{ atMs: now - 59_000 }],
      fingerprint,
      alarmDurationMs: 2_000,
    })
    expect(at59[0]?.isPeak).toBe(true)
    expect(at59.slice(2).every((b) => !b.isPeak)).toBe(true)

    const at60 = composeFingerprintBars({
      barCount: 72,
      windowStartMs: now,
      windowEndMs: end,
      peaks: [{ atMs: now - 60_000 }],
      fingerprint,
      alarmDurationMs: 2_000,
    })
    expect(at60[0]?.isPeak).toBe(false)
  })

  test('future stamps stay one bar wide for short alarms', () => {
    const fingerprint = new Float32Array([1, 1, 1])
    const now = 0
    const bars = composeFingerprintBars({
      barCount: 72,
      windowStartMs: now,
      windowEndMs: now + 3 * 3_600_000,
      peaks: [{ atMs: now + 30 * 60_000 }],
      fingerprint,
      alarmDurationMs: 2_000,
    })
    expect(bars.filter((b) => b.isPeak).length).toBe(1)
  })

  test('overlapping stamps stack taller than a single stamp', () => {
    const fingerprint = new Float32Array(8).fill(1)
    const one = composeFingerprintBars({
      barCount: 20,
      windowStartMs: 0,
      windowEndMs: 20_000,
      peaks: [{ atMs: 10_000 }],
      fingerprint,
      alarmDurationMs: 2_000,
    })
    const two = composeFingerprintBars({
      barCount: 20,
      windowStartMs: 0,
      windowEndMs: 20_000,
      peaks: [{ atMs: 10_000 }, { atMs: 10_500 }],
      fingerprint,
      alarmDurationMs: 2_000,
    })
    const maxOne = Math.max(...one.map((b) => b.height))
    const maxTwo = Math.max(...two.map((b) => b.height))
    expect(maxTwo).toBeGreaterThan(maxOne)
    expect(maxOne).toBeLessThan(0.75)
  })
})
