import { inArray } from 'drizzle-orm'
import type { BossAppearanceState, BossChances } from '@tibia-true-face/shared'
import {
  createEmptyBossAppearanceState,
  feedBossAppearanceState,
  generateBossDistributionsFromStates,
  computeBossChancesForWorld,
  nextBossChancesFetchUtcMs,
  TIBIA_GAME_TIMEZONE,
  zonedDateParts,
  zonedLocalToUtcMs,
} from '@tibia-true-face/shared'
import { createDb } from '@tibia-true-face/db'
import { bossAppearanceState, bossChances } from '@tibia-true-face/db/schema'
import {
  bossKillsFromTibiaMapsDay,
  collectWorldNamesFromWorldsResponse,
  fetchTibiaMapsKillStatsDay,
  fetchTibiaMapsLatestKillStats,
  fetchWorldsFromTibiaData,
  listDateYmdsInclusive,
  TIBIAMAPS_KILL_STATS_START_DATE,
} from '@tibia-true-face/tibia-data'
import { workerAppConfig } from '../../emq/config'
import { isTibiaMapsArchiveBackfillComplete } from './kill-statistics-archive'

type Db = ReturnType<typeof createDb>

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

/** `/v4/worlds` can exceed the default 30s Tibiadata client timeout during busy periods. */
const WORLDS_LIST_TIMEOUT_MS = 90_000

const TIBIAMAPS_FETCH_TIMEOUT_MS = 30_000

/** Parallel GitHub raw GETs while backfilling history for one world. */
const BACKFILL_FETCH_CONCURRENCY = 8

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

/** Midday Berlin on a tibiamaps date file — used for SS-relative appearance timestamps. */
function berlinNoonForDateYmd(dateYmd: string): Date {
  const [y, m, d] = dateYmd.split('-').map(Number) as [number, number, number]
  return new Date(
    zonedLocalToUtcMs({ year: y, month: m, day: d }, 12, 0, 0, TIBIA_GAME_TIMEZONE),
  )
}

function appearanceNeedsBackfill(state: BossAppearanceState | undefined): boolean {
  if (state == null) return true
  if (!state.latest.hash) return true
  for (const boss of Object.values(state.bosses)) {
    if (boss.appearences.length > 0) return false
  }
  return true
}

function backfillFromYmd(latestYmd: string): string {
  const days = workerAppConfig.bossChances.backfillDays
  if (days <= 0) return latestYmd
  const [y, m, d] = latestYmd.split('-').map(Number) as [number, number, number]
  const start = new Date(Date.UTC(y, m - 1, d - (days - 1)))
  const from = start.toISOString().slice(0, 10)
  return from < TIBIAMAPS_KILL_STATS_START_DATE ? TIBIAMAPS_KILL_STATS_START_DATE : from
}

async function mapPool<T, R>(
  items: T[],
  concurrency: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> {
  if (items.length === 0) return []
  const out = new Array<R>(items.length)
  let nextIndex = 0
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (true) {
      const i = nextIndex
      nextIndex += 1
      if (i >= items.length) return
      out[i] = await fn(items[i]!)
    }
  })
  await Promise.all(workers)
  return out
}

async function feedWorldFromTibiaMaps(
  db: Db,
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

  let next = before
  const delay = workerAppConfig.bossChances.httpDelayMs

  if (appearanceNeedsBackfill(before)) {
    // Avoid a shallow current-repo backfill while the one-time archive migration
    // still owns full history (archive → current) for empty worlds.
    if (!(await isTibiaMapsArchiveBackfillComplete(db))) {
      return { next: before, ok: true }
    }
    const fromYmd = backfillFromYmd(latest.dateYmd)
    const dates = listDateYmdsInclusive(fromYmd, latest.dateYmd)
    const days = await mapPool(dates, BACKFILL_FETCH_CONCURRENCY, async (dateYmd) => {
      if (dateYmd === latest.dateYmd) return { dateYmd, day: latest.day }
      const day = await fetchTibiaMapsKillStatsDay(worldName, dateYmd, {
        timeoutMs: TIBIAMAPS_FETCH_TIMEOUT_MS,
      })
      return { dateYmd, day }
    })
    for (const { dateYmd, day } of days) {
      if (!day) continue
      const kills = bossKillsFromTibiaMapsDay(day)
      next = feedBossAppearanceState(next, kills, berlinNoonForDateYmd(dateYmd)).next
    }
    if (delay > 0) await sleep(delay)
    return { next, ok: true }
  }

  const kills = bossKillsFromTibiaMapsDay(latest.day)
  next = feedBossAppearanceState(
    next,
    kills,
    berlinNoonForDateYmd(latest.dateYmd),
  ).next
  if (delay > 0) await sleep(delay)
  return { next, ok: true }
}

/**
 * Pulls kill statistics from tibiamaps/tibia-kill-stats, updates `boss_appearance_state`,
 * then recomputes distributions and upserts per-world `boss_chances` (exevo pipeline).
 */
export async function runBossChancesRebuildJob(
  db: Db,
): Promise<{ worlds: number; appearances: number; chances: number; failedWorlds: number; nextRunAt: string }> {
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
      const { next, ok } = await feedWorldFromTibiaMaps(db, w, before)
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
