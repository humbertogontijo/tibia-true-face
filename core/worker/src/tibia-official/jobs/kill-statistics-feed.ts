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
  nextDateYmd,
  type TibiaMapsKillStatsDay,
} from '@tibia-true-face/tibia-data'
import { workerAppConfig } from '../../emq/config'

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

export const TIBIAMAPS_FETCH_TIMEOUT_MS = 30_000

/** Default yield after each day so HTTP + EMQ lock timers can run. */
const YIELD_BETWEEN_DAYS_MS = 50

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
  /** True when `toYmd` was not fully covered (hit `maxDates` / `maxWallMs`). */
  truncated: boolean
  /** Number of calendar days walked this call. */
  daysApplied: number
}

async function fetchOneDay(
  worldName: string,
  dateYmd: string,
  cachedDay?: { dateYmd: string; day: TibiaMapsKillStatsDay },
): Promise<TibiaMapsKillStatsDay | null> {
  if (cachedDay && dateYmd === cachedDay.dateYmd) return cachedDay.day
  return await fetchTibiaMapsKillStatsDay(worldName, dateYmd, {
    timeoutMs: TIBIAMAPS_FETCH_TIMEOUT_MS,
  })
}

/**
 * Fetch and apply tibiamaps day files from `fromYmd`..`toYmd` (inclusive), oldest first.
 *
 * Walks dates one-by-one (no multi-year date array, no parallel JSON bodies) so the
 * Bun heap stays roughly one day-file + appearance state. Advances
 * `lastKillStatsDateYmd` for every day — including 404/gap days — so retries never
 * re-walk covered history.
 */
export async function feedKillStatsDateRange(args: {
  worldName: string
  before: BossAppearanceState
  fromYmd: string
  toYmd: string
  /** Avoid re-fetching a day already loaded (e.g. `latest.json` resolution). */
  cachedDay?: { dateYmd: string; day: TibiaMapsKillStatsDay }
  /** Soft cap on days applied this call. */
  maxDates?: number
  /** Soft cap on wall time; stop after the current day once exceeded. */
  maxWallMs?: number
  onDay?: (state: BossAppearanceState) => Promise<void>
}): Promise<FeedKillStatsRangeResult> {
  const { worldName, before, fromYmd, toYmd, cachedDay, maxDates, maxWallMs, onDay } =
    args
  if (fromYmd > toYmd) {
    return { next: before, fedThroughYmd: null, truncated: false, daysApplied: 0 }
  }

  let next = before
  let fedThroughYmd: string | null = null
  let truncated = false
  let applied = 0
  const startedAt = Date.now()
  const delay = Math.max(workerAppConfig.bossChances.httpDelayMs, YIELD_BETWEEN_DAYS_MS)

  for (let dateYmd = fromYmd; dateYmd <= toYmd; dateYmd = nextDateYmd(dateYmd)) {
    if (maxDates != null && applied >= maxDates) {
      truncated = true
      break
    }
    if (maxWallMs != null && applied > 0 && Date.now() - startedAt >= maxWallMs) {
      truncated = true
      break
    }

    // One day JSON at a time — never Promise.all a chunk of large kill-stat files.
    const day = await fetchOneDay(worldName, dateYmd, cachedDay)
    if (day) {
      const kills = bossKillsFromTibiaMapsDay(day)
      next = feedBossAppearanceState(next, kills, berlinNoonForDateYmd(dateYmd)).next
    }
    next = withLastKillStatsDateYmd(next, dateYmd)
    fedThroughYmd = dateYmd
    applied += 1

    if (onDay) await onDay(next)
    await sleep(delay)
  }

  return { next, fedThroughYmd, truncated, daysApplied: applied }
}
