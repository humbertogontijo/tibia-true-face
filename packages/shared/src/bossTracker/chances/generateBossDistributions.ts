import { dayDiffBetween } from './dayDiff'
import type { BossAppearanceState } from '../appearanceTypes'
import {
  type Distribution,
  apply1DayRule,
  calculateDistribution,
  denoiseDistribution,
} from './distributionUtils'

const getAppearenceIntervals = (appearences: number[]): number[] => {
  const intervals: number[] = []
  if (appearences.length < 2) return intervals
  appearences.forEach((currentTimestamp, currentIndex) => {
    const nextTimestamp = appearences[currentIndex + 1]
    if (nextTimestamp == null) return
    intervals.push(Math.round(dayDiffBetween(currentTimestamp, nextTimestamp)))
  })
  return intervals
}

/**
 * Build empirical per-boss interval distributions from all worlds’ appearance history (exevo `generateBossDistributions`).
 */
export function generateBossDistributionsFromStates(
  states: readonly BossAppearanceState[],
): Record<string, Distribution> {
  const bossIntervals: Record<string, number[]> = {}

  for (const st of states) {
    for (const { name, appearences } of Object.values(st.bosses)) {
      const intervals = getAppearenceIntervals(appearences)
      bossIntervals[name] = [...(bossIntervals[name] ?? []), ...intervals]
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
