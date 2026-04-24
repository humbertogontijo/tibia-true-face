import type { BossStats } from '../types'
import type { BossSpawnSchema } from '../bossSpawnSchema'
import { dayDiffBetween } from './dayDiff'
import { chanceTomorrowTimestampMs } from './exevoTime'
import {
  type Distribution,
  dilluteDistribution,
  normalizeDistributionRange,
  offsetDistribution,
} from './distributionUtils'

type CalculateChanceArgs = {
  appearences: number[]
  distribution: Distribution
  bossSchema?: BossSpawnSchema
  isTomorrow?: boolean
}

/**
 * exevo `calculateStats` in `TrackBosses/tasks/calculateBossChances.ts`
 */
export function calculateBossStatsFromSchema({
  appearences,
  distribution,
  bossSchema,
  isTomorrow = true,
}: CalculateChanceArgs): Pick<
  BossStats,
  'currentChance' | 'expectedIn' | 'daysLeftForPossibleSpawns'
> {
  if (!bossSchema) return {}
  if (appearences.length === 0) return {}

  const tomorrowTimestamp = chanceTomorrowTimestampMs(isTomorrow, new Date())

  const { fixedDaysFrequency, spawnCount } = bossSchema

  if (spawnCount) {
    return {
      daysLeftForPossibleSpawns: appearences
        .slice(-spawnCount)
        .map(
          (appearence) =>
            fixedDaysFrequency.min -
            Math.round(
              dayDiffBetween(appearence, tomorrowTimestamp, false),
            ),
        ),
    }
  }

  const [lastAppearence] = appearences.slice(-1)
  const daysSinceThen = Math.round(
    dayDiffBetween(lastAppearence, tomorrowTimestamp),
  )

  if (daysSinceThen < fixedDaysFrequency.min) {
    return {
      currentChance: 0,
      expectedIn: Math.abs(fixedDaysFrequency.min - daysSinceThen),
    }
  }

  if (daysSinceThen <= fixedDaysFrequency.max) {
    if (distribution.size === 0) {
      return { currentChance: 0, expectedIn: 1 }
    }
    const endOfDistribution = Math.max(...distribution.keys())
    const normalizedDistribution = normalizeDistributionRange(distribution, {
      min: daysSinceThen,
      max: endOfDistribution,
    })
    const currentChance = normalizedDistribution.get(daysSinceThen)
    if (currentChance) {
      return { currentChance: normalizedDistribution.get(daysSinceThen) }
    }
    return { currentChance: 0, expectedIn: 1 }
  }

  const nextPossibleRange = {
    min: 2 * fixedDaysFrequency.min,
    max: 2 * fixedDaysFrequency.max,
  }

  if (daysSinceThen < nextPossibleRange.min) {
    return {
      currentChance: 0,
      expectedIn: Math.abs(nextPossibleRange.min - daysSinceThen),
    }
  }

  if (daysSinceThen <= nextPossibleRange.max) {
    if (distribution.size === 0) {
      return {}
    }
    const rangeDistance = nextPossibleRange.min - fixedDaysFrequency.min
    const estimatedNextDistribution = offsetDistribution(
      rangeDistance,
      dilluteDistribution(
        normalizeDistributionRange(distribution, fixedDaysFrequency),
      ),
    )
    return { currentChance: estimatedNextDistribution.get(daysSinceThen) }
  }

  return {}
}
