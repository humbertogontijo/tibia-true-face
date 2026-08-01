import { eq } from 'drizzle-orm'
import type { Queue } from 'elephantmq'
import type { BossAppearanceState, BossChances } from '@tibia-true-face/shared'
import {
  createEmptyBossAppearanceState,
  generateBossDistributionsFromStates,
  computeBossChancesForWorld,
  TIBIA_GAME_TIMEZONE,
  zonedDateParts,
} from '@tibia-true-face/shared'
import { createDb } from '@tibia-true-face/db'
import { auctionWorkerState, bossAppearanceState, bossChances } from '@tibia-true-face/db/schema'
import {
  collectWorldNamesFromWorldsResponse,
  fetchTibiaMapsLatestKillStats,
  fetchWorldsFromTibiaData,
  TIBIAMAPS_KILL_STATS_ARCHIVE_START_DATE,
} from '@tibia-true-face/tibia-data'
import {
  killStatisticsJobPriority,
  killStatisticsQueueName,
  killStatisticsSharedJobOpts,
  killStatisticsTaskIdentifiers,
} from '../../kill-statistics-queue'
import { enqueueOnQueues } from '../../emq/enqueue-job'
import {
  TIBIAMAPS_ARCHIVE_BACKFILL_COMPLETE_KEY,
  TIBIAMAPS_ARCHIVE_BACKFILL_WORLDS_KEY,
} from '../constants'
import {
  feedKillStatsDateRange,
  resolveKillStatsFetchFromYmd,
  TIBIAMAPS_FETCH_TIMEOUT_MS,
} from './kill-statistics-feed'

type Db = ReturnType<typeof createDb>

/** One world per EMQ tick so HTTP/API stay responsive in the shared fullstack process. */
const WORLDS_PER_TICK = 1
const WORLDS_LIST_TIMEOUT_MS = 90_000
/**
 * Cap days processed per tick. Keep well under EMQ `lockDuration` (15m): on a 1-CPU
 * host, ~120 days of tibiamaps fetches ran ~20m and starved lock renewal → process exit.
 */
const MAX_DATES_PER_TICK = 24
/** Pause between archive jobs so HTTP/lock timers can run. */
const CONTINUE_DELAY_MS = 5_000

function berlinDateYmd(at: Date = new Date()): string {
  const p = zonedDateParts(at, TIBIA_GAME_TIMEZONE)
  return `${String(p.year).padStart(4, '0')}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`
}

function parseCompletedWorlds(raw: string | undefined): string[] {
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.filter((w): w is string => typeof w === 'string' && w.trim().length > 0)
  } catch {
    return []
  }
}

export async function isTibiaMapsArchiveBackfillComplete(db: Db): Promise<boolean> {
  const [row] = await db
    .select({ value: auctionWorkerState.value })
    .from(auctionWorkerState)
    .where(eq(auctionWorkerState.key, TIBIAMAPS_ARCHIVE_BACKFILL_COMPLETE_KEY))
    .limit(1)
  return row?.value === '1'
}

async function readCompletedWorlds(db: Db): Promise<Set<string>> {
  const [row] = await db
    .select({ value: auctionWorkerState.value })
    .from(auctionWorkerState)
    .where(eq(auctionWorkerState.key, TIBIAMAPS_ARCHIVE_BACKFILL_WORLDS_KEY))
    .limit(1)
  return new Set(parseCompletedWorlds(row?.value))
}

async function writeCompletedWorlds(db: Db, worlds: Set<string>): Promise<void> {
  const value = JSON.stringify([...worlds].sort())
  await db
    .insert(auctionWorkerState)
    .values({ key: TIBIAMAPS_ARCHIVE_BACKFILL_WORLDS_KEY, value })
    .onConflictDoUpdate({
      target: auctionWorkerState.key,
      set: { value },
    })
}

async function markArchiveComplete(db: Db): Promise<void> {
  await db
    .insert(auctionWorkerState)
    .values({ key: TIBIAMAPS_ARCHIVE_BACKFILL_COMPLETE_KEY, value: '1' })
    .onConflictDoUpdate({
      target: auctionWorkerState.key,
      set: { value: '1' },
    })
}

async function loadWorldAppearance(
  db: Db,
  worldName: string,
): Promise<BossAppearanceState> {
  const [row] = await db
    .select()
    .from(bossAppearanceState)
    .where(eq(bossAppearanceState.worldName, worldName))
    .limit(1)
  return row?.payload ?? createEmptyBossAppearanceState(worldName)
}

async function saveWorldAppearance(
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

/**
 * Feed one world's history from the watermark (or archive start) through latest.
 * Persists after each date chunk so ticks can resume without re-reading old days.
 */
async function feedWorldHistoryTick(
  db: Db,
  worldName: string,
): Promise<{ next: BossAppearanceState; caughtUp: boolean; fedThroughYmd: string | null }> {
  const todayYmd = berlinDateYmd()
  const yesterday = (() => {
    const [y, m, d] = todayYmd.split('-').map(Number) as [number, number, number]
    return new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10)
  })()

  const before = await loadWorldAppearance(db, worldName)
  const latest = await fetchTibiaMapsLatestKillStats(worldName, {
    timeoutMs: TIBIAMAPS_FETCH_TIMEOUT_MS,
    fallbackDates: [todayYmd, yesterday],
  })
  const endCurrent = latest?.dateYmd ?? todayYmd
  const fromYmd = resolveKillStatsFetchFromYmd(
    before,
    TIBIAMAPS_KILL_STATS_ARCHIVE_START_DATE,
  )

  if (fromYmd > endCurrent) {
    return { next: before, caughtUp: true, fedThroughYmd: before.lastKillStatsDateYmd ?? null }
  }

  const ts = new Date()
  // Persist once per tick (not per date chunk) so we don't saturate the shared PG pool
  // that elephantmq also needs for lock renewal.
  const { next, fedThroughYmd, truncated } = await feedKillStatsDateRange({
    worldName,
    before,
    fromYmd,
    toYmd: endCurrent,
    cachedDay: latest ?? undefined,
    maxDates: MAX_DATES_PER_TICK,
  })

  await saveWorldAppearance(db, worldName, next, ts)
  const caughtUp = !truncated && (fedThroughYmd == null || fedThroughYmd >= endCurrent)
  return { next, caughtUp, fedThroughYmd }
}

/** Upsert boss_chances only for `worldNames`, using distributions from those + peers already in DB. */
async function upsertChancesForWorlds(
  db: Db,
  worldNames: string[],
): Promise<number> {
  if (worldNames.length === 0) return 0

  const existingRows = await db.select().from(bossAppearanceState)
  const byWorld = new Map<string, BossAppearanceState>()
  for (const row of existingRows) {
    byWorld.set(row.worldName, row.payload)
  }

  const now = Date.now()
  const ts = new Date()
  const states = [...byWorld.values()]
  const distributions = generateBossDistributionsFromStates(states)

  let chanceRows = 0
  for (const w of worldNames) {
    const appearance = byWorld.get(w)
    if (!appearance) continue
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
  return chanceRows
}

async function enqueueArchiveContinue(killStatisticsQueue: Queue): Promise<void> {
  await enqueueOnQueues(
    { [killStatisticsQueueName]: killStatisticsQueue },
    killStatisticsTaskIdentifiers.ARCHIVE_BACKFILL,
    {},
    {
      queueName: killStatisticsQueueName,
      jobKey: 'bazaar_kill_statistics_archive',
      jobKeyMode: 'replace',
      priority: killStatisticsJobPriority.ARCHIVE_BACKFILL,
      maxAttempts: killStatisticsSharedJobOpts.maxAttempts,
      runAt: new Date(Date.now() + CONTINUE_DELAY_MS),
    },
  )
}

/**
 * One-time migration: rebuild boss appearance history from the archived tibiamaps
 * kill-stats dump (2022-08-23 → 2025-12-04) plus the current repo through latest.
 * Resumes per world from `lastKillStatsDateYmd`; caps days per tick and re-enqueues.
 */
export async function runBossChancesArchiveBackfillJob(
  db: Db,
  killStatisticsQueue: Queue,
): Promise<{
  skip?: string
  processed: number
  remaining: number
  complete: boolean
  chances?: number
  caughtUp?: boolean
  fedThroughYmd?: string | null
}> {
  if (await isTibiaMapsArchiveBackfillComplete(db)) {
    return { skip: 'tibiamaps_archive_already_complete', processed: 0, remaining: 0, complete: true }
  }

  const response = await fetchWorldsFromTibiaData({ timeoutMs: WORLDS_LIST_TIMEOUT_MS })
  const worldNames = collectWorldNamesFromWorldsResponse(response)
  const done = await readCompletedWorlds(db)
  const pending = worldNames.filter((w) => !done.has(w))
  const batch = pending.slice(0, WORLDS_PER_TICK)

  if (batch.length === 0) {
    await markArchiveComplete(db)
    console.log('[kill-statistics-archive] complete (no pending worlds)')
    return { processed: 0, remaining: 0, complete: true }
  }

  const w = batch[0]!
  console.log(
    `[kill-statistics-archive] processing ${w}; ${pending.length - 1} other worlds after this`,
  )

  try {
    const { caughtUp, fedThroughYmd } = await feedWorldHistoryTick(db, w)

    if (!caughtUp) {
      console.log(
        `[kill-statistics-archive] ${w} progress through ${fedThroughYmd}; continuing next tick`,
      )
      await enqueueArchiveContinue(killStatisticsQueue)
      return {
        processed: 1,
        remaining: pending.length,
        complete: false,
        caughtUp: false,
        fedThroughYmd,
      }
    }

    // Chances only when a world finishes — avoids full-table distribution work every tick.
    const chances = await upsertChancesForWorlds(db, [w])
    done.add(w)
    await writeCompletedWorlds(db, done)
    console.log(`[kill-statistics-archive] world ok ${w} through ${fedThroughYmd}`)

    const remaining = worldNames.filter((name) => !done.has(name)).length
    console.log(
      `[kill-statistics-archive] published chances=${chances} for ${w}; remaining=${remaining}`,
    )

    if (remaining > 0) {
      await enqueueArchiveContinue(killStatisticsQueue)
      return {
        processed: 1,
        remaining,
        complete: false,
        chances,
        caughtUp: true,
        fedThroughYmd,
      }
    }

    await markArchiveComplete(db)
    console.log(`[kill-statistics-archive] complete worlds=${worldNames.length}`)
    return {
      processed: 1,
      remaining: 0,
      complete: true,
      chances,
      caughtUp: true,
      fedThroughYmd,
    }
  } catch (err) {
    // Keep watermark progress; do not mark the world done so the next tick resumes.
    console.warn(`[kill-statistics-archive] world failed ${w}; will retry`, err)
    await enqueueArchiveContinue(killStatisticsQueue)
    return {
      processed: 0,
      remaining: pending.length,
      complete: false,
      caughtUp: false,
    }
  }
}
