import { eq } from 'drizzle-orm'
import type { Queue } from 'elephantmq'
import type { BossAppearanceState, BossChances } from '@tibia-true-face/shared'
import {
  createEmptyBossAppearanceState,
  feedBossAppearanceState,
  generateBossDistributionsFromStates,
  computeBossChancesForWorld,
  TIBIA_GAME_TIMEZONE,
  zonedDateParts,
  zonedLocalToUtcMs,
} from '@tibia-true-face/shared'
import { createDb } from '@tibia-true-face/db'
import { auctionWorkerState, bossAppearanceState, bossChances } from '@tibia-true-face/db/schema'
import {
  bossKillsFromTibiaMapsDay,
  collectWorldNamesFromWorldsResponse,
  fetchTibiaMapsKillStatsDay,
  fetchTibiaMapsLatestKillStats,
  fetchWorldsFromTibiaData,
  listDateYmdsInclusive,
  TIBIAMAPS_KILL_STATS_ARCHIVE_END_DATE,
  TIBIAMAPS_KILL_STATS_ARCHIVE_START_DATE,
  TIBIAMAPS_KILL_STATS_START_DATE,
} from '@tibia-true-face/tibia-data'
import {
  killStatisticsJobPriority,
  killStatisticsQueueName,
  killStatisticsSharedJobOpts,
  killStatisticsTaskIdentifiers,
} from '../../kill-statistics-queue'
import { workerAppConfig } from '../../emq/config'
import { enqueueOnQueues } from '../../emq/enqueue-job'
import {
  TIBIAMAPS_ARCHIVE_BACKFILL_COMPLETE_KEY,
  TIBIAMAPS_ARCHIVE_BACKFILL_WORLDS_KEY,
} from '../constants'

type Db = ReturnType<typeof createDb>

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

const TIBIAMAPS_FETCH_TIMEOUT_MS = 30_000
/** Parallel fetches per date chunk — kept small so we never buffer years of JSON. */
const DATE_CHUNK_SIZE = 4
/** One world per EMQ tick so HTTP/API stay responsive in the shared fullstack process. */
const WORLDS_PER_TICK = 1
const WORLDS_LIST_TIMEOUT_MS = 90_000
/** Yield between date chunks so Bun can serve HTTP while archive runs. */
const YIELD_BETWEEN_CHUNKS_MS = 25

function berlinDateYmd(at: Date = new Date()): string {
  const p = zonedDateParts(at, TIBIA_GAME_TIMEZONE)
  return `${String(p.year).padStart(4, '0')}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`
}

function berlinNoonForDateYmd(dateYmd: string): Date {
  const [y, m, d] = dateYmd.split('-').map(Number) as [number, number, number]
  return new Date(
    zonedLocalToUtcMs({ year: y, month: m, day: d }, 12, 0, 0, TIBIA_GAME_TIMEZONE),
  )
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

/**
 * Feed one world's full history chronologically without retaining every day JSON
 * in memory — fetch a small chunk, apply in order, drop the chunk, yield.
 */
async function feedWorldFullHistory(worldName: string): Promise<BossAppearanceState> {
  const todayYmd = berlinDateYmd()
  const yesterday = (() => {
    const [y, m, d] = todayYmd.split('-').map(Number) as [number, number, number]
    return new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10)
  })()

  const latest = await fetchTibiaMapsLatestKillStats(worldName, {
    timeoutMs: TIBIAMAPS_FETCH_TIMEOUT_MS,
    fallbackDates: [todayYmd, yesterday],
  })
  const endCurrent = latest?.dateYmd ?? todayYmd

  const dates = [
    ...listDateYmdsInclusive(
      TIBIAMAPS_KILL_STATS_ARCHIVE_START_DATE,
      TIBIAMAPS_KILL_STATS_ARCHIVE_END_DATE,
    ),
    ...listDateYmdsInclusive(TIBIAMAPS_KILL_STATS_START_DATE, endCurrent),
  ]

  let next = createEmptyBossAppearanceState(worldName)
  const delay = workerAppConfig.bossChances.httpDelayMs

  for (let i = 0; i < dates.length; i += DATE_CHUNK_SIZE) {
    const chunk = dates.slice(i, i + DATE_CHUNK_SIZE)
    const fetched = await Promise.all(
      chunk.map(async (dateYmd) => {
        if (latest && dateYmd === latest.dateYmd) {
          return { dateYmd, day: latest.day }
        }
        const day = await fetchTibiaMapsKillStatsDay(worldName, dateYmd, {
          timeoutMs: TIBIAMAPS_FETCH_TIMEOUT_MS,
        })
        return { dateYmd, day }
      }),
    )
    for (const { dateYmd, day } of fetched) {
      if (!day) continue
      const kills = bossKillsFromTibiaMapsDay(day)
      next = feedBossAppearanceState(next, kills, berlinNoonForDateYmd(dateYmd)).next
    }
    if (delay > 0) await sleep(delay)
    else await sleep(YIELD_BETWEEN_CHUNKS_MS)
  }

  return next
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

/**
 * One-time migration: rebuild boss appearance history from the archived tibiamaps
 * kill-stats dump (2022-08-23 → 2025-12-04) plus the current repo through latest.
 * One world per tick; streams date chunks; publishes chances only for that world.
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

  const ts = new Date()
  const w = batch[0]!
  console.log(
    `[kill-statistics-archive] processing ${w}; ${pending.length - 1} remaining after tick`,
  )

  try {
    const next = await feedWorldFullHistory(w)
    await db
      .insert(bossAppearanceState)
      .values({ worldName: w, payload: next, updatedAt: ts })
      .onConflictDoUpdate({
        target: [bossAppearanceState.worldName],
        set: { payload: next, updatedAt: ts },
      })
    done.add(w)
    await writeCompletedWorlds(db, done)
    console.log(`[kill-statistics-archive] world ok ${w}`)
  } catch (err) {
    console.warn(`[kill-statistics-archive] world failed ${w}`, err)
    done.add(w)
    await writeCompletedWorlds(db, done)
  }

  // Only rewrite chances for the world we just finished (distributions still use all peers).
  const chances = await upsertChancesForWorlds(db, [w])
  const remaining = worldNames.filter((name) => !done.has(name)).length
  console.log(
    `[kill-statistics-archive] published chances=${chances} for ${w}; remaining=${remaining}`,
  )

  if (remaining > 0) {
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
        // Small delay so HTTP can catch up between worlds.
        runAt: new Date(Date.now() + 2_000),
      },
    )
    return { processed: 1, remaining, complete: false, chances }
  }

  await markArchiveComplete(db)
  console.log(`[kill-statistics-archive] complete worlds=${worldNames.length}`)

  return { processed: 1, remaining: 0, complete: true, chances }
}
