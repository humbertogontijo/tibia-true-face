import { MILLISECONDS_IN_DAY } from './timings'
import type { BossAppearanceState } from '../appearanceTypes'
import {
  type Distribution,
  apply1DayRule,
  calculateDistribution,
  denoiseDistribution,
} from './distributionUtils'

/**
 * Appearance timestamps are written as SS-relative Berlin midnights
 * (`serverSaveDayTimestampMs` in the kill-stats feeder). Interval days are then
 * just ms-deltas — no Berlin `Intl` work per pair (critical for 93-world rebuilds).
 */
const getAppearenceIntervals = (appearences: number[]): number[] => {
  const n = appearences.length
  if (n < 2) return []
  const intervals: number[] = new Array(n - 1)
  for (let i = 0; i < n - 1; i++) {
    const a = appearences[i]!
    const b = appearences[i + 1]!
    intervals[i] = a === b ? 0 : Math.round(Math.abs(b - a) / MILLISECONDS_IN_DAY)
  }
  return intervals
}

/**
 * Build empirical per-boss interval distributions from all worlds’ appearance history (exevo `generateBossDistributions`).
 */
export function generateBossDistributionsFromStates(
  states: readonly BossAppearanceState[],
  options?: { onProgress?: (done: number, total: number) => void },
): Record<string, Distribution> {
  const bossIntervals: Record<string, number[]> = {}
  const total = states.length
  const reportEvery = Math.max(1, Math.floor(total / 10))

  for (let s = 0; s < total; s++) {
    const st = states[s]!
    for (const { name, appearences } of Object.values(st.bosses)) {
      const intervals = getAppearenceIntervals(appearences)
      if (intervals.length === 0) continue
      const bucket = bossIntervals[name]
      if (bucket) {
        for (let i = 0; i < intervals.length; i++) {
          bucket.push(intervals[i]!)
        }
      } else {
        bossIntervals[name] = intervals
      }
    }
    if (options?.onProgress && ((s + 1) % reportEvery === 0 || s + 1 === total)) {
      options.onProgress(s + 1, total)
    }
  }

  const bossDistributions: Record<string, Distribution> = {}
  for (const [bossName, intervals] of Object.entries(bossIntervals)) {
    if (intervals.length === 0) continue
    bossDistributions[bossName] = apply1DayRule(
      denoiseDistribution(calculateDistribution(intervals)),
    )
  }
  return bossDistributions
}
