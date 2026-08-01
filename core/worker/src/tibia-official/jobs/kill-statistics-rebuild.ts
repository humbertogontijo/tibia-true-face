import { inArray } from 'drizzle-orm'
import type { BossAppearanceState, BossChances } from '@tibia-true-face/shared'
import {
  createEmptyBossAppearanceState,
  generateBossDistributionsFromStates,
  computeBossChancesForWorld,
  nextBossChancesFetchUtcMs,
  TIBIA_GAME_TIMEZONE,
  zonedDateParts,
} from '@tibia-true-face/shared'
import { createDb } from '@tibia-true-face/db'
import { bossAppearanceState, bossChances } from '@tibia-true-face/db/schema'
import {
  collectWorldNamesFromWorldsResponse,
  fetchTibiaMapsLatestKillStats,
  fetchWorldsFromTibiaData,
  TIBIAMAPS_KILL_STATS_START_DATE,
} from '@tibia-true-face/tibia-data'
import { workerAppConfig } from '../../emq/config'
import { isTibiaMapsArchiveBackfillComplete } from './kill-statistics-archive'
import {
  feedKillStatsDateRange,
  resolveKillStatsFetchFromYmd,
  TIBIAMAPS_FETCH_TIMEOUT_MS,
} from './kill-statistics-feed'

type Db = ReturnType<typeof createDb>

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

/** `/v4/worlds` can exceed the default 30s Tibiadata client timeout during busy periods. */
const WORLDS_LIST_TIMEOUT_MS = 90_000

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

/** Berlin calendar YYYY-MM-DD for `at`. */
function berlinDateYmd(at: Date = new Date()): string {
  const p = zonedDateParts(at, TIBIA_GAME_TIMEZONE)
  return `${String(p.year).padStart(4, '0')}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`
}

function backfillFromYmd(latestYmd: string): string {
  const days = workerAppConfig.bossChances.backfillDays
  if (days <= 0) return latestYmd
  const [y, m, d] = latestYmd.split('-').map(Number) as [number, number, number]
  const start = new Date(Date.UTC(y, m - 1, d - (days - 1)))
  const from = start.toISOString().slice(0, 10)
  return from < TIBIAMAPS_KILL_STATS_START_DATE ? TIBIAMAPS_KILL_STATS_START_DATE : from
}

async function feedWorldFromTibiaMaps(
  worldName: string,
  before: BossAppearanceState,
): Promise<{ next: BossAppearanceState; ok: boolean }> {
  const todayYmd = berlinDateYmd()
  const yesterday = (() => {
    const [y, m, d] = todayYmd.split('-').map(Number) as [number, number, number]
    return new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10)
  })()

  const latest = await fetchTibiaMapsLatestKillStats(worldName, {
    timeoutMs: TIBIAMAPS_FETCH_TIMEOUT_MS,
    fallbackDates: [todayYmd, yesterday],
  })
  if (!latest) {
    return { next: before, ok: false }
  }

  const fromYmd = resolveKillStatsFetchFromYmd(
    before,
    backfillFromYmd(latest.dateYmd),
  )
  if (fromYmd > latest.dateYmd) {
    return { next: before, ok: true }
  }

  const { next } = await feedKillStatsDateRange({
    worldName,
    before,
    fromYmd,
    toYmd: latest.dateYmd,
    cachedDay: latest,
  })
  return { next, ok: true }
}

/**
 * Pulls kill statistics from tibiamaps/tibia-kill-stats, updates `boss_appearance_state`,
 * then recomputes distributions and upserts per-world `boss_chances` (exevo pipeline).
 *
 * While the one-time archive backfill is still running, skips tibiamaps fetches so it
 * alone owns chronological history / watermarks.
 */
export async function runBossChancesRebuildJob(
  db: Db,
): Promise<{
  worlds: number
  appearances: number
  chances: number
  failedWorlds: number
  nextRunAt: string
  skip?: string
}> {
  if (!(await isTibiaMapsArchiveBackfillComplete(db))) {
    return {
      skip: 'waiting_for_archive_backfill',
      worlds: 0,
      appearances: 0,
      chances: 0,
      failedWorlds: 0,
      nextRunAt: new Date(nextBossChancesFetchUtcMs()).toISOString(),
    }
  }

  const response = await fetchWorldsForBossPipeline()
  const worldNames = collectWorldNamesFromWorldsResponse(response)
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
    const before = byWorld.get(w) ?? createEmptyBossAppearanceState(w)
    try {
      const { next, ok } = await feedWorldFromTibiaMaps(w, before)
      if (!ok) {
        console.warn('[kill-statistics-rebuild] tibiamaps miss', w)
        failedWorlds.push(w)
        byWorld.set(w, before)
        continue
      }
      byWorld.set(w, next)
      await db
        .insert(bossAppearanceState)
        .values({ worldName: w, payload: next, updatedAt: ts })
        .onConflictDoUpdate({
          target: [bossAppearanceState.worldName],
          set: { payload: next, updatedAt: ts },
        })
    } catch (err) {
      console.warn('[kill-statistics-rebuild] tibiamaps failed', w, err)
      failedWorlds.push(w)
    }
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
