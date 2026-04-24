import type { BossStats } from './types'
import { getDateRelativeToSS } from './timeServerSave'

const MS_PER_DAY = 86_400_000
const SPAWN_DATE_OF_MONTH = 13

type FeroxaPick = Pick<BossStats, 'currentChance' | 'expectedIn'>

/**
 * Full moon / Feroxa schedule approximation (exevo behavior).
 * `getNextDayFeroxa` shifts the check to “tomorrow” for the tracker.
 */
export function getFeroxaStats(
  getNextDayFeroxa = false,
  now: Date = new Date(),
): FeroxaPick {
  const ssDate = getDateRelativeToSS(now)
  if (getNextDayFeroxa) {
    ssDate.setUTCDate(ssDate.getUTCDate() + 1)
  }
  const dayOfMonth = ssDate.getUTCDate()

  if (dayOfMonth === SPAWN_DATE_OF_MONTH) {
    return { currentChance: 1 }
  }
  if (dayOfMonth < SPAWN_DATE_OF_MONTH) {
    return {
      currentChance: 0,
      expectedIn: SPAWN_DATE_OF_MONTH - dayOfMonth,
    }
  }
  const next = getDateRelativeToSS(now)
  next.setUTCMonth(next.getUTCMonth() + 1)
  next.setUTCDate(SPAWN_DATE_OF_MONTH)
  return {
    currentChance: 0,
    expectedIn: Math.round((+next - +getDateRelativeToSS(now)) / MS_PER_DAY),
  }
}

export const FEROXA_BOSS_NAME = 'Feroxa' as const
