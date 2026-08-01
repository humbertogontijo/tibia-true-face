import type { BossAppearanceState } from '@tibia-true-face/shared'
import {
  feedBossAppearanceState,
  TIBIA_GAME_TIMEZONE,
  withLastKillStatsDateYmd,
  zonedDateParts,
  zonedLocalToUtcMs,
} from '@tibia-true-face/shared'
import {
  bossKillsFromTibiaMapsDay,
  fetchTibiaMapsKillStatsDay,
  listDateYmdsInclusive,
  nextDateYmd,
  type TibiaMapsKillStatsDay,
} from '@tibia-true-face/tibia-data'
import { workerAppConfig } from '../../emq/config'

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

export const TIBIAMAPS_FETCH_TIMEOUT_MS = 30_000

/** Parallel fetches per date chunk — kept small so we never buffer years of JSON. */
export const DATE_CHUNK_SIZE = 4

/** Yield between date chunks so Bun can serve HTTP while archive/rebuild runs. */
const YIELD_BETWEEN_CHUNKS_MS = 25

function berlinDateYmd(at: Date = new Date()): string {
  const p = zonedDateParts(at, TIBIA_GAME_TIMEZONE)
  return `${String(p.year).padStart(4, '0')}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`
}

/** Midday Berlin on a tibiamaps date file — used for SS-relative appearance timestamps. */
export function berlinNoonForDateYmd(dateYmd: string): Date {
  const [y, m, d] = dateYmd.split('-').map(Number) as [number, number, number]
  return new Date(
    zonedLocalToUtcMs({ year: y, month: m, day: d }, 12, 0, 0, TIBIA_GAME_TIMEZONE),
  )
}

/**
 * First day still needed after prior progress.
 * Prefers `lastKillStatsDateYmd`; falls back to the calendar day of `latest.timestamp`
 * for legacy rows, else `fallbackStartYmd`.
 */
export function resolveKillStatsFetchFromYmd(
  state: BossAppearanceState,
  fallbackStartYmd: string,
): string {
  if (state.lastKillStatsDateYmd) {
    return nextDateYmd(state.lastKillStatsDateYmd)
  }
  if (state.latest.timestamp > 0) {
    return nextDateYmd(berlinDateYmd(new Date(state.latest.timestamp)))
  }
  return fallbackStartYmd
}

export type FeedKillStatsRangeResult = {
  next: BossAppearanceState
  /** Inclusive last day considered in this call (fetched or skipped gap). */
  fedThroughYmd: string | null
  /** True when `toYmd` was not fully covered (hit `maxDates`). */
  truncated: boolean
}

/**
 * Fetch and apply tibiamaps day files from `fromYmd`..`toYmd` (inclusive), oldest first.
 * Advances `lastKillStatsDateYmd` for every day in range — including 404/gap days —
 * so retries never re-walk covered history. Optional `onChunk` persists mid-range.
 */
export async function feedKillStatsDateRange(args: {
  worldName: string
  before: BossAppearanceState
  fromYmd: string
  toYmd: string
  /** Avoid re-fetching a day already loaded (e.g. `latest.json` resolution). */
  cachedDay?: { dateYmd: string; day: TibiaMapsKillStatsDay }
  maxDates?: number
  onChunk?: (state: BossAppearanceState) => Promise<void>
}): Promise<FeedKillStatsRangeResult> {
  const { worldName, before, fromYmd, toYmd, cachedDay, maxDates, onChunk } = args
  if (fromYmd > toYmd) {
    return { next: before, fedThroughYmd: null, truncated: false }
  }

  let dates = listDateYmdsInclusive(fromYmd, toYmd)
  let truncated = false
  if (maxDates != null && maxDates >= 0 && dates.length > maxDates) {
    dates = dates.slice(0, maxDates)
    truncated = true
  }
  if (dates.length === 0) {
    return { next: before, fedThroughYmd: null, truncated: false }
  }

  let next = before
  const delay = workerAppConfig.bossChances.httpDelayMs

  for (let i = 0; i < dates.length; i += DATE_CHUNK_SIZE) {
    const chunk = dates.slice(i, i + DATE_CHUNK_SIZE)
    const fetched = await Promise.all(
      chunk.map(async (dateYmd) => {
        if (cachedDay && dateYmd === cachedDay.dateYmd) {
          return { dateYmd, day: cachedDay.day }
        }
        const day = await fetchTibiaMapsKillStatsDay(worldName, dateYmd, {
          timeoutMs: TIBIAMAPS_FETCH_TIMEOUT_MS,
        })
        return { dateYmd, day }
      }),
    )
    for (const { dateYmd, day } of fetched) {
      if (day) {
        const kills = bossKillsFromTibiaMapsDay(day)
        next = feedBossAppearanceState(next, kills, berlinNoonForDateYmd(dateYmd)).next
      }
      next = withLastKillStatsDateYmd(next, dateYmd)
    }
    if (onChunk) await onChunk(next)
    if (delay > 0) await sleep(delay)
    else await sleep(YIELD_BETWEEN_CHUNKS_MS)
  }

  return {
    next,
    fedThroughYmd: dates[dates.length - 1] ?? null,
    truncated,
  }
}
