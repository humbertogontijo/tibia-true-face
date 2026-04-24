import { sortBossesBy } from './sortBossesBy'
import type { BossStats } from './types'

const MS_PER_DAY = 86_400_000
const MAX_RECENTLY_APPEARED_MS = 4 * MS_PER_DAY

/**
 * Bosses with a `lastAppearence` in the last 4 days, sorted by most recent first
 * (exevo `fetchRecentlyAppearedBosses` behavior).
 */
export function filterRecentlyAppearedBosses(
  bosses: readonly BossStats[],
  nowMs: number = Date.now(),
): Pick<BossStats, 'name' | 'lastAppearence'>[] {
  const plucked: Pick<BossStats, 'name' | 'lastAppearence'>[] = []
  for (const b of bosses) {
    const { name, lastAppearence: la } = b
    if (la == null) continue
    if (nowMs - la > MAX_RECENTLY_APPEARED_MS) continue
    plucked.push({ name, lastAppearence: la })
  }
  plucked.sort((a, b) =>
    sortBossesBy.recentlyAppeared(
      { name: a.name, lastAppearence: a.lastAppearence },
      { name: b.name, lastAppearence: b.lastAppearence },
    ),
  )
  return plucked
}
