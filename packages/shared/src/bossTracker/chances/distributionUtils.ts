/**
 * Empirical distribution maps (exevo `TrackBosses/tasks/utils.ts`).
 */
export type Distribution = Map<number, number>

type DaysRange = { min: number; max: number }

const makeRangeArray = (start: number, end: number): number[] => {
  const array: number[] = []
  for (let i = start; i <= end; i += 1) {
    array.push(i)
  }
  return array
}

export const offsetDistribution = (
  offsetBy: number,
  distribution: Distribution,
): Distribution => {
  const newDistribution: Distribution = new Map()
  for (const [interval, chance] of distribution) {
    newDistribution.set(interval + offsetBy, chance)
  }
  return newDistribution
}

export const normalizeDistributionRange = (
  distribution: Distribution,
  { min, max }: DaysRange,
): Distribution => {
  const newDistribution: Distribution = new Map()
  const intervalsWithinRange = new Set(makeRangeArray(min, max))

  let remainingProbabilityCeil = 0
  distribution.forEach((chance, interval) => {
    if (intervalsWithinRange.has(interval)) {
      remainingProbabilityCeil += chance
    }
  })

  distribution.forEach((chance, interval) => {
    if (intervalsWithinRange.has(interval)) {
      newDistribution.set(
        interval,
        +(chance / remainingProbabilityCeil).toFixed(4),
      )
    }
  })
  return newDistribution
}

export const dilluteDistribution = (distribution: Distribution): Distribution => {
  const intervals = [...distribution.keys()]
  const distributionLength = intervals.length
  const min = Math.min(...intervals)
  const newDistribution: Distribution = new Map()

  const applyValuesStartingAt = (startingOffset: number) => {
    let offsetInc = 0
    for (const chance of distribution.values()) {
      const offset = startingOffset + offsetInc
      newDistribution.set(offset, (newDistribution.get(offset) ?? 0) + chance)
      offsetInc += 1
    }
  }

  for (let offsetInc = 0; offsetInc < distributionLength; offsetInc += 1) {
    const offset = min + offsetInc
    applyValuesStartingAt(offset)
  }

  return normalizeDistributionRange(newDistribution, {
    min: Math.min(...newDistribution.keys()),
    max: Math.max(...newDistribution.keys()),
  })
}

const RELEVANT_FREQUENCY = 0.01

const denoiseDistribution = (distribution: Distribution): Distribution => {
  const denoisedDistribution: Distribution = new Map()
  for (const [interval, frequency] of distribution.entries()) {
    if (frequency >= RELEVANT_FREQUENCY) {
      denoisedDistribution.set(+interval, frequency)
    }
  }
  return denoisedDistribution
}

const apply1DayRule = (distribution: Distribution): Distribution => {
  if (distribution.get(1) && !distribution.get(2)) {
    distribution.delete(1)
  }
  return distribution
}

const calculateDistribution = (intervals: number[]): Distribution => {
  if (intervals.length === 0) return new Map()
  // Single pass O(n) histogram — never scan the whole sample for each day bin.
  const counts = new Map<number, number>()
  for (let i = 0; i < intervals.length; i++) {
    const interval = intervals[i]!
    counts.set(interval, (counts.get(interval) ?? 0) + 1)
  }
  const dataSize = intervals.length
  const distribution: Distribution = new Map()
  for (const [interval, occurrences] of counts) {
    distribution.set(interval, +(occurrences / dataSize).toFixed(4))
  }
  return distribution
}

export { denoiseDistribution, apply1DayRule, calculateDistribution }
