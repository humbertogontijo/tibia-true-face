import { bossStatistics } from '../bossSpawnSchema'
import { trackedBossTokens, type BossToken } from '../trackedBosses'
import type { BossChances, BossStats } from '../types'
import type { BossAppearanceState } from '../appearanceTypes'
import type { Distribution } from './distributionUtils'
import { calculateBossStatsFromSchema } from './calculateStats'
import { applyFeroxaToChances } from '../applyFeroxa'

type Args = {
  world: string
  appearance: BossAppearanceState
  distributions: Record<string, Distribution>
  lastUpdated: number
  isTomorrow?: boolean
}

/**
 * One world’s `BossChances` row from appearance history + global distributions.
 */
export function computeBossChancesForWorld({
  world,
  appearance,
  distributions,
  lastUpdated,
  isTomorrow = true,
}: Args): BossChances {
  const bosses: BossStats[] = []
  for (const token of Object.keys(trackedBossTokens) as BossToken[]) {
    const displayName = trackedBossTokens[token]
    const { name, appearences } = appearance.bosses[token]
    const [lastAppearence] = appearences.slice(-1)
    const schema = bossStatistics.get(displayName)
    const distribution = distributions[displayName] ?? new Map<number, number>()
    const stats = calculateBossStatsFromSchema({
      appearences,
      distribution,
      bossSchema: schema,
      isTomorrow,
    })
    bosses.push({
      name,
      lastAppearence,
      ...stats,
    })
  }

  const base: BossChances = {
    server: world,
    lastUpdated,
    bosses,
  }
  return applyFeroxaToChances(base, isTomorrow, new Date())
}
