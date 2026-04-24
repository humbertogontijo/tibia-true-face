import { FEROXA_BOSS_NAME, getFeroxaStats } from './getFeroxaStats'
import type { BossChances, BossStats } from './types'

/**
 * Injects exevo-style Feroxa stats; call after loading JSON from store/API.
 * `getNextDayFeroxa` matches exevo’s tracker (tomorrow for chance display).
 */
export function applyFeroxaToBosses(
  bosses: readonly BossStats[],
  getNextDayFeroxa = true,
  now: Date = new Date(),
): BossStats[] {
  const fer = getFeroxaStats(getNextDayFeroxa, now)
  return bosses.map((b) =>
    b.name === FEROXA_BOSS_NAME ? { ...b, ...fer } : b,
  )
}

/**
 * Shallow clone of chances with Feroxa applied and server field unchanged.
 */
export function applyFeroxaToChances(
  chances: BossChances,
  getNextDayFeroxa = true,
  now?: Date,
): BossChances {
  return {
    ...chances,
    bosses: applyFeroxaToBosses(
      chances.bosses,
      getNextDayFeroxa,
      now ?? new Date(),
    ),
  }
}
