import { eq } from 'drizzle-orm'
import type { Db } from './index'
import { DAILY_BOOSTS_ROW_ID, dailyBoosts } from './schema'

export type DailyBoostsRow = {
  id: string
  boostedCreatureName: string | null
  boostedCreatureFileName: string | null
  boostedBossName: string | null
  boostedBossFileName: string | null
  observedAt: Date
}

export async function getDailyBoosts(db: Db): Promise<DailyBoostsRow | null> {
  const [row] = await db
    .select()
    .from(dailyBoosts)
    .where(eq(dailyBoosts.id, DAILY_BOOSTS_ROW_ID))
    .limit(1)
  if (!row) return null
  return {
    id: row.id,
    boostedCreatureName: row.boostedCreatureName,
    boostedCreatureFileName: row.boostedCreatureFileName,
    boostedBossName: row.boostedBossName,
    boostedBossFileName: row.boostedBossFileName,
    observedAt: row.observedAt,
  }
}

export async function upsertDailyBoosts(
  db: Db,
  data: {
    boostedCreatureName: string | null
    boostedCreatureFileName: string | null
    boostedBossName: string | null
    boostedBossFileName: string | null
  },
  observedAt: Date = new Date(),
): Promise<void> {
  await db
    .insert(dailyBoosts)
    .values({
      id: DAILY_BOOSTS_ROW_ID,
      boostedCreatureName: data.boostedCreatureName,
      boostedCreatureFileName: data.boostedCreatureFileName,
      boostedBossName: data.boostedBossName,
      boostedBossFileName: data.boostedBossFileName,
      observedAt,
    })
    .onConflictDoUpdate({
      target: [dailyBoosts.id],
      set: {
        boostedCreatureName: data.boostedCreatureName,
        boostedCreatureFileName: data.boostedCreatureFileName,
        boostedBossName: data.boostedBossName,
        boostedBossFileName: data.boostedBossFileName,
        observedAt,
      },
    })
}
