import { inArray } from 'drizzle-orm'
import type { BossChances, BossAppearanceState } from '@tibia-true-face/shared'
import {
  createEmptyBossAppearanceState,
  feedBossAppearanceState,
  generateBossDistributionsFromStates,
  computeBossChancesForWorld,
  nextBossChancesFetchUtcMs,
} from '@tibia-true-face/shared'
import { createDb } from '@tibia-true-face/db'
import { bossAppearanceState, bossChances } from '@tibia-true-face/db/schema'
import {
  collectWorldNamesFromWorldsResponse,
  fetchWorldsFromTibiaData,
  killStatisticsPageUrl,
  parseLastDayBossKills,
} from '@tibia-true-face/tibia-data'
import { fetchHtmlIso8859, TIBIA_SITE_ROOT } from '@tibia-true-face/tibia-official'
import { workerAppConfig } from '../../emq/config'

type Db = ReturnType<typeof createDb>

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

/** `/v4/worlds` can exceed the default 30s Tibiadata client timeout during busy periods. */
const WORLDS_LIST_TIMEOUT_MS = 90_000

/** Tibia.com kill-stats pages can be slow; allow longer than default HTML fetches. */
const KILL_STATISTICS_PAGE_TIMEOUT_MS = 60_000

function isLikelyFetchTimeout(err: unknown): boolean {
  if (err instanceof DOMException && err.name === 'TimeoutError') return true
  if (err instanceof Error && /timed out|TimeoutError|aborted/i.test(err.message)) return true
  return false
}

async function fetchWorldsForBossPipeline(): Promise<Awaited<ReturnType<typeof fetchWorldsFromTibiaData>>> {
  const attempts = 3
  let last: unknown
  for (let i = 0; i < attempts; i++) {
    try {
      return await fetchWorldsFromTibiaData({ timeoutMs: WORLDS_LIST_TIMEOUT_MS })
    } catch (e) {
      last = e
      if (!isLikelyFetchTimeout(e) || i === attempts - 1) throw e
      await sleep(2500 * (i + 1))
    }
  }
  throw last
}

async function fetchKillStatisticsPage(worldName: string): Promise<string> {
  return fetchHtmlIso8859(killStatisticsPageUrl(worldName), {
    referer: TIBIA_SITE_ROOT,
    timeoutMs: KILL_STATISTICS_PAGE_TIMEOUT_MS,
  })
}

/**
 * Fetches kill statistics per world, updates `boss_appearance_state`, then recomputes
 * distributions and upserts per-world `boss_chances` (exevo pipeline).
 */
export async function runBossChancesRebuildJob(
  db: Db,
): Promise<{ worlds: number; appearances: number; chances: number; failedWorlds: number; nextRunAt: string }> {
  const response = await fetchWorldsForBossPipeline()
  const worldNames = collectWorldNamesFromWorldsResponse(response)
  const httpDelay = workerAppConfig.bossChances.httpDelayMs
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

  const failedWorlds: string[] = []

  for (const w of worldNames) {
    let rawHtml: string
    try {
      rawHtml = await fetchKillStatisticsPage(w)
    } catch (err) {
      console.warn('[kill-statistics-rebuild] fetch failed', w, err)
      failedWorlds.push(w)
      await sleep(httpDelay)
      continue
    }

    let kills: Record<string, { playersKilled: number; killedByPlayers: number }>
    try {
      kills = parseLastDayBossKills(rawHtml)
    } catch (err) {
      console.warn('[kill-statistics-rebuild] parse failed', w, err)
      failedWorlds.push(w)
      await sleep(httpDelay)
      continue
    }

    const before = byWorld.get(w) ?? createEmptyBossAppearanceState(w)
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

  const failureRate =
    worldNames.length > 0 ? failedWorlds.length / worldNames.length : 0
  if (worldNames.length > 0 && failureRate > 0.5) {
    throw new Error(
      `[kill-statistics-rebuild] too many world failures (${failedWorlds.length}/${worldNames.length})`,
    )
  }

  return {
    worlds: worldNames.length,
    appearances: worldNames.length - failedWorlds.length,
    chances: chanceRows,
    failedWorlds: failedWorlds.length,
    nextRunAt: new Date(nextBossChancesFetchUtcMs()).toISOString(),
  }
}
