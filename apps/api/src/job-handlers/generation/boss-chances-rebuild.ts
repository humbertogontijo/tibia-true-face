import { inArray } from 'drizzle-orm'
import type { BossChances, BossAppearanceState } from '@tibiagram/shared'
import {
  createEmptyBossAppearanceState,
  feedBossAppearanceState,
  generateBossDistributionsFromStates,
  computeBossChancesForWorld,
  onBazaarTibiaHttpBlockedError,
  waitForBazaarTibiaHttpCooldown,
} from '@tibiagram/shared'
import { createDb } from '@tibiagram/db'
import { bossAppearanceState, bossChances } from '@tibiagram/db/schema'
import {
  fetchKillStatisticsPage,
  parseLastDayBossKills,
} from '@tibiagram/tibia-official'
import { collectWorldNamesFromWorldsResponse, fetchWorldsFromTibiaData } from '@tibiagram/tibia-data'
import { bazaarWorkerConfig } from '../../graphile/config'

type Db = ReturnType<typeof createDb>

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

/**
 * Fetches kill statistics per world, updates `boss_appearance_state`, then recomputes
 * distributions and upserts per-world `boss_chances` (exevo pipeline).
 */
export async function runBossChancesRebuildJob(
  db: Db,
): Promise<{ worlds: number; appearances: number; chances: number }> {
  const response = await fetchWorldsFromTibiaData()
  const worldNames = collectWorldNamesFromWorldsResponse(response)
  const httpDelay = bazaarWorkerConfig.bossChances.httpDelayMs
  const now = Date.now()
  const ts = new Date()

  const existingRows =
    worldNames.length > 0
      ? await db
          .select()
          .from(bossAppearanceState)
          .where(inArray(bossAppearanceState.worldName, worldNames))
      : []
  const byWorld = new Map<string, BossAppearanceState>()
  for (const row of existingRows) {
    byWorld.set(row.worldName, row.payload)
  }

  for (const w of worldNames) {
    await waitForBazaarTibiaHttpCooldown()
    let rawHtml: string
    try {
      rawHtml = await fetchKillStatisticsPage(w)
    } catch (e) {
      onBazaarTibiaHttpBlockedError(e)
      console.warn(
        `[api-worker] boss_chances: fetch kill stats failed for ${w}:`,
        e,
      )
      await sleep(httpDelay)
      continue
    }

    let kills: Record<string, { playersKilled: number; killedByPlayers: number }>
    try {
      kills = parseLastDayBossKills(rawHtml)
    } catch (e) {
      console.warn(
        `[api-worker] boss_chances: parse kill stats failed for ${w}:`,
        e,
      )
      await sleep(httpDelay)
      continue
    }

    const before =
      byWorld.get(w) ?? createEmptyBossAppearanceState(w)
    const { next } = feedBossAppearanceState(before, kills)
    byWorld.set(w, next)

    await db
      .insert(bossAppearanceState)
      .values({ worldName: w, payload: next, updatedAt: ts })
      .onConflictDoUpdate({
        target: [bossAppearanceState.worldName],
        set: { payload: next, updatedAt: ts },
      })
    await sleep(httpDelay)
  }

  const states = worldNames
    .map((w) => byWorld.get(w))
    .filter((s): s is BossAppearanceState => s != null)
  const distributions = generateBossDistributionsFromStates(states)

  let chanceRows = 0
  for (const w of worldNames) {
    const appearance = byWorld.get(w) ?? createEmptyBossAppearanceState(w)
    const payload: BossChances = computeBossChancesForWorld({
      world: w,
      appearance,
      distributions,
      lastUpdated: now,
    })
    await db
      .insert(bossChances)
      .values({ worldName: w, payload, updatedAt: ts })
      .onConflictDoUpdate({
        target: [bossChances.worldName],
        set: { payload, updatedAt: ts },
      })
    chanceRows += 1
  }

  return {
    worlds: worldNames.length,
    appearances: worldNames.length,
    chances: chanceRows,
  }
}
