/**
 * Shared tibiamaps kill-stats → appearance → boss_chances helpers.
 *
 * - **Migrate** (`runBossChancesMigration`): archive + current repos from watermark
 *   or {@link TIBIAMAPS_KILL_STATS_ARCHIVE_START_DATE} through latest; gap-fill on boot.
 * - **Worker** (`runBossChancesLatestJob`): only advances watermarked worlds through
 *   `latest.json` (normally 0–1 day). History is never opened by the worker.
 */

import { inArray } from 'drizzle-orm'
import type { BossAppearanceState, BossChances } from '@tibia-true-face/shared'
import {
  createEmptyBossAppearanceState,
  generateBossDistributionsFromStates,
  computeBossChancesForWorld,
  mostRecentServerSaveMs,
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
  TIBIAMAPS_KILL_STATS_ARCHIVE_START_DATE,
} from '@tibia-true-face/tibia-data'
import {
  feedKillStatsDateRange,
  resolveKillStatsFetchFromYmd,
  TIBIAMAPS_FETCH_TIMEOUT_MS,
} from './kill-statistics-feed'

export type Db = ReturnType<typeof createDb>

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

/** `/v4/worlds` can exceed the default 30s Tibiadata client timeout during busy periods. */
const WORLDS_LIST_TIMEOUT_MS = 90_000

function isLikelyFetchTimeout(err: unknown): boolean {
  if (err instanceof DOMException && err.name === 'TimeoutError') return true
  if (err instanceof Error && /timed out|TimeoutError|aborted/i.test(err.message)) return true
  return false
}

function isTransientWorldsListError(err: unknown): boolean {
  if (isLikelyFetchTimeout(err)) return true
  if (err instanceof Error && /->\s*(502|503|504)\b/.test(err.message)) return true
  return false
}

export async function fetchWorldsForBossPipeline(): Promise<
  Awaited<ReturnType<typeof fetchWorldsFromTibiaData>>
> {
  const attempts = 3
  let last: unknown
  for (let i = 0; i < attempts; i++) {
    try {
      return await fetchWorldsFromTibiaData({ timeoutMs: WORLDS_LIST_TIMEOUT_MS })
    } catch (e) {
      last = e
      if (!isTransientWorldsListError(e) || i === attempts - 1) throw e
      await sleep(2500 * (i + 1))
    }
  }
  throw last
}

function berlinDateYmd(at: Date = new Date()): string {
  const p = zonedDateParts(at, TIBIA_GAME_TIMEZONE)
  return `${String(p.year).padStart(4, '0')}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`
}

function berlinYesterdayYmd(todayYmd: string = berlinDateYmd()): string {
  const [y, m, d] = todayYmd.split('-').map(Number) as [number, number, number]
  return new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10)
}

export async function loadAppearanceByWorld(
  db: Db,
  worldNames: string[],
): Promise<Map<string, BossAppearanceState>> {
  const byWorld = new Map<string, BossAppearanceState>()
  if (worldNames.length === 0) return byWorld
  const rows = await db
    .select()
    .from(bossAppearanceState)
    .where(inArray(bossAppearanceState.worldName, worldNames))
  for (const row of rows) {
    byWorld.set(row.worldName, row.payload)
  }
  return byWorld
}

export async function saveAppearance(
  db: Db,
  worldName: string,
  payload: BossAppearanceState,
  ts: Date,
): Promise<void> {
  await db
    .insert(bossAppearanceState)
    .values({ worldName, payload, updatedAt: ts })
    .onConflictDoUpdate({
      target: [bossAppearanceState.worldName],
      set: { payload, updatedAt: ts },
    })
}

/** Recompute distributions + upsert `boss_chances` for every world in `byWorld`. */
export async function upsertBossChancesForWorlds(
  db: Db,
  worldNames: string[],
  byWorld: Map<string, BossAppearanceState>,
  nowMs: number = Date.now(),
  logPrefix: string = '[boss-chances]',
): Promise<number> {
  const ts = new Date(nowMs)
  const states = worldNames
    .map((w) => byWorld.get(w))
    .filter((s): s is BossAppearanceState => s != null)

  console.log(
    `${logPrefix} recompute chances: building distributions from ${states.length} worlds…`,
  )
  const t0 = Date.now()
  const distributions = generateBossDistributionsFromStates(states, {
    onProgress: (done, total) => {
      console.log(
        `${logPrefix} recompute chances: scanning appearances ${done}/${total} worlds…`,
      )
    },
  })
  console.log(
    `${logPrefix} recompute chances: distributions ready bosses=${Object.keys(distributions).length} ms=${Date.now() - t0}`,
  )

  let chanceRows = 0
  for (let i = 0; i < worldNames.length; i++) {
    const w = worldNames[i]!
    const appearance = byWorld.get(w) ?? createEmptyBossAppearanceState(w)
    const payload: BossChances = computeBossChancesForWorld({
      world: w,
      appearance,
      distributions,
      lastUpdated: nowMs,
    })
    await db
      .insert(bossChances)
      .values({ worldName: w, payload, updatedAt: ts })
      .onConflictDoUpdate({
        target: [bossChances.worldName],
        set: { payload, updatedAt: ts },
      })
    chanceRows += 1
    if ((i + 1) % 20 === 0 || i + 1 === worldNames.length) {
      console.log(
        `${logPrefix} recompute chances: upserted ${i + 1}/${worldNames.length}`,
      )
    }
  }
  return chanceRows
}

export type FeedWorldResult = {
  next: BossAppearanceState
  /** Days actually walked (0 = already at/past latest). */
  daysApplied: number
  latestYmd: string | null
  ok: boolean
  /** Already watermarked through latest — no HTTP day files needed after latest check. */
  upToDate: boolean
}

/**
 * Pull latest pointer, then feed only days still missing after the appearance watermark.
 * `historyStartYmd` is used only when the world has no watermark (migration cold start).
 */
export async function feedWorldThroughLatest(args: {
  worldName: string
  before: BossAppearanceState
  historyStartYmd: string
  /** Soft caps for cooperative ticks (omit in migrate for full catch-up). */
  maxDates?: number
  maxWallMs?: number
}): Promise<FeedWorldResult> {
  const { worldName, before, historyStartYmd, maxDates, maxWallMs } = args
  const todayYmd = berlinDateYmd()
  const latest = await fetchTibiaMapsLatestKillStats(worldName, {
    timeoutMs: TIBIAMAPS_FETCH_TIMEOUT_MS,
    fallbackDates: [todayYmd, berlinYesterdayYmd(todayYmd)],
  })
  if (!latest) {
    return {
      next: before,
      daysApplied: 0,
      latestYmd: null,
      ok: false,
      upToDate: false,
    }
  }

  const fromYmd = resolveKillStatsFetchFromYmd(before, historyStartYmd)
  if (fromYmd > latest.dateYmd) {
    return {
      next: before,
      daysApplied: 0,
      latestYmd: latest.dateYmd,
      ok: true,
      upToDate: true,
    }
  }

  const { next, truncated, daysApplied } = await feedKillStatsDateRange({
    worldName,
    before,
    fromYmd,
    toYmd: latest.dateYmd,
    cachedDay: latest,
    maxDates,
    maxWallMs,
  })

  return {
    next,
    daysApplied,
    latestYmd: latest.dateYmd,
    ok: true,
    upToDate: !truncated && (next.lastKillStatsDateYmd ?? '') >= latest.dateYmd,
  }
}

export type BossChancesMigrationResult = {
  worlds: number
  upToDate: number
  fed: number
  failed: number
  daysApplied: number
  chances: number
  skip?: string
}

/**
 * Sync migrate path: walk archive + current tibiamaps repos for every world through latest.
 * Idempotent — watermarks mean already-caught-up worlds cost one `latest.json` fetch.
 */
export async function runBossChancesMigration(db: Db): Promise<BossChancesMigrationResult> {
  const response = await fetchWorldsForBossPipeline()
  const worldNames = collectWorldNamesFromWorldsResponse(response)
  const byWorld = await loadAppearanceByWorld(db, worldNames)
  const ts = new Date()

  let upToDate = 0
  let fed = 0
  let failed = 0
  let daysApplied = 0
  const failedNames: string[] = []

  console.log(
    `[boss-chances-migrate] start worlds=${worldNames.length} historyFrom=${TIBIAMAPS_KILL_STATS_ARCHIVE_START_DATE}`,
  )

  for (let i = 0; i < worldNames.length; i++) {
    const w = worldNames[i]!
    const before = byWorld.get(w) ?? createEmptyBossAppearanceState(w)
    try {
      const result = await feedWorldThroughLatest({
        worldName: w,
        before,
        historyStartYmd: TIBIAMAPS_KILL_STATS_ARCHIVE_START_DATE,
      })
      if (!result.ok) {
        console.warn(`[boss-chances-migrate] tibiamaps miss ${w}`)
        failed += 1
        failedNames.push(w)
        byWorld.set(w, before)
        continue
      }
      byWorld.set(w, result.next)
      daysApplied += result.daysApplied
      if (result.upToDate && result.daysApplied === 0) {
        upToDate += 1
      } else {
        fed += 1
        await saveAppearance(db, w, result.next, ts)
        console.log(
          `[boss-chances-migrate] ${w} fed days=${result.daysApplied} through=${result.next.lastKillStatsDateYmd ?? result.latestYmd} (${i + 1}/${worldNames.length})`,
        )
      }
    } catch (err) {
      console.warn(`[boss-chances-migrate] failed ${w}`, err)
      failed += 1
      failedNames.push(w)
      byWorld.set(w, before)
    }
  }

  console.log(
    `[boss-chances-migrate] feed complete upToDate=${upToDate} fed=${fed} failed=${failed} daysApplied=${daysApplied}; recomputing boss_chances…`,
  )

  const now = Date.now()
  const chances = await upsertBossChancesForWorlds(
    db,
    worldNames,
    byWorld,
    now,
    '[boss-chances-migrate]',
  )

  const failureRate = worldNames.length > 0 ? failed / worldNames.length : 0
  if (worldNames.length > 0 && failureRate > 0.5) {
    throw new Error(
      `[boss-chances-migrate] too many world failures (${failed}/${worldNames.length}): ${failedNames.slice(0, 8).join(', ')}`,
    )
  }

  console.log(
    `[boss-chances-migrate] done worlds=${worldNames.length} upToDate=${upToDate} fed=${fed} failed=${failed} daysApplied=${daysApplied} chances=${chances}`,
  )

  return {
    worlds: worldNames.length,
    upToDate,
    fed,
    failed,
    daysApplied,
    chances,
  }
}

export type BossChancesLatestJobResult = {
  worlds: number
  appearances: number
  chances: number
  failedWorlds: number
  skippedNoHistory: number
  upToDate: number
  nextRunAt: string
  skip?: string
}

/** Chance math is SS-relative; recompute at least once after each server save. */
async function bossChancesStaleSinceServerSave(
  db: Db,
  nowMs: number,
): Promise<boolean> {
  const [row] = await db
    .select({ updatedAt: bossChances.updatedAt })
    .from(bossChances)
    .limit(1)
  if (row == null) return true
  return row.updatedAt.getTime() < mostRecentServerSaveMs(nowMs)
}

/**
 * Worker job: pull tibiamaps `latest` for worlds that already have history.
 * Does not open empty worlds (history is migrate-only).
 */
export async function runBossChancesLatestJob(db: Db): Promise<BossChancesLatestJobResult> {
  const response = await fetchWorldsForBossPipeline()
  const worldNames = collectWorldNamesFromWorldsResponse(response)
  const byWorld = await loadAppearanceByWorld(db, worldNames)
  const ts = new Date()
  const now = Date.now()

  let failedWorlds = 0
  let skippedNoHistory = 0
  let upToDate = 0
  let appearances = 0

  for (const w of worldNames) {
    const before = byWorld.get(w)
    // Cold worlds require migrate (archive + current repos); do not invent a near-today watermark.
    if (before == null || before.lastKillStatsDateYmd == null) {
      skippedNoHistory += 1
      if (before) byWorld.set(w, before)
      continue
    }

    try {
      const result = await feedWorldThroughLatest({
        worldName: w,
        before,
        // Watermark always wins; this floor is only used for empty/legacy states.
        historyStartYmd: before.lastKillStatsDateYmd,
      })
      if (!result.ok) {
        console.warn('[kill-statistics-latest] tibiamaps miss', w)
        failedWorlds += 1
        byWorld.set(w, before)
        continue
      }
      byWorld.set(w, result.next)
      if (result.daysApplied > 0) {
        await saveAppearance(db, w, result.next, ts)
        appearances += 1
      } else {
        upToDate += 1
      }
    } catch (err) {
      console.warn('[kill-statistics-latest] tibiamaps failed', w, err)
      failedWorlds += 1
      byWorld.set(w, before)
    }
  }

  const processed = worldNames.length - skippedNoHistory
  const failureRate = processed > 0 ? failedWorlds / processed : 0
  if (processed > 0 && failureRate > 0.5) {
    throw new Error(
      `[kill-statistics-latest] too many world failures (${failedWorlds}/${processed})`,
    )
  }

  const needChanceRefresh =
    appearances > 0 || (await bossChancesStaleSinceServerSave(db, now))

  // No new kill-stat days and chances already refreshed for this SS cycle.
  if (!needChanceRefresh) {
    console.log(
      `[kill-statistics-latest] up to date worlds=${worldNames.length} upToDate=${upToDate} skippedNoHistory=${skippedNoHistory} failed=${failedWorlds}`,
    )
    return {
      worlds: worldNames.length,
      appearances: 0,
      chances: 0,
      failedWorlds,
      skippedNoHistory,
      upToDate,
      nextRunAt: new Date(nextBossChancesFetchUtcMs(now)).toISOString(),
      skip: 'up_to_date',
    }
  }

  // Include empty placeholders only for worlds we touched / already had; still emit
  // chance rows for every listed world so API stays complete.
  for (const w of worldNames) {
    if (!byWorld.has(w)) {
      byWorld.set(w, createEmptyBossAppearanceState(w))
    }
  }

  const chances = await upsertBossChancesForWorlds(db, worldNames, byWorld, now)

  return {
    worlds: worldNames.length,
    appearances,
    chances,
    failedWorlds,
    skippedNoHistory,
    upToDate,
    nextRunAt: new Date(nextBossChancesFetchUtcMs(now)).toISOString(),
  }
}
