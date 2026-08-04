/**
 * Central Tibia.com daily timings used for bazaar and boss data.
 *
 * - **Server save** — 10:00 Europe/Berlin (CET/CEST).
 * - **Kill statistics** on Tibia.com are published a fixed duration after server save
 *   (commonly cited as ~17h15 → ~03:15 Berlin).
 * - **tibiamaps/tibia-kill-stats** scrapes at 04:00 / 04:30 / 05:00 Berlin (GitHub Actions).
 * - **Boss pipeline** polls tibiamaps on a short interval with no due window — watermarks
 *   make re-runs cheap when `latest.json` has not advanced.
 */

import {
  mostRecentServerSaveMs,
  nextEventAfterServerSave,
  nextServerSaveMs,
  TIBIA_GAME_TIMEZONE,
  TIBIA_SERVER_SAVE_LOCAL_HOUR,
  TIBIA_SERVER_SAVE_UTC_HOUR,
} from './tibiaTimeZone'

const MINUTE_MS = 60 * 1000

export {
  TIBIA_GAME_TIMEZONE,
  TIBIA_SERVER_SAVE_LOCAL_HOUR,
  /** @deprecated Approximate UTC hour (CEST only). Prefer Berlin helpers. */
  TIBIA_SERVER_SAVE_UTC_HOUR,
  mostRecentServerSaveMs,
  nextServerSaveMs,
} from './tibiaTimeZone'

/**
 * After each server save, kill statistics (Tibia.com) are updated after this offset.
 * Source: community timing (e.g. ~17h15 after server save).
 */
export const TIBIA_KILL_STATISTICS_DELAY_AFTER_SERVER_SAVE_MS = (17 * 60 + 15) * MINUTE_MS

/**
 * tibiamaps kill-stats GitHub publish (~04:00 Berlin) relative to server save (10:00).
 * @see https://github.com/tibiamaps/tibia-kill-stats/blob/main/.github/workflows/update.yml
 */
export const TIBIAMAPS_KILL_STATS_PUBLISH_DELAY_AFTER_SERVER_SAVE_MS =
  18 * 60 * MINUTE_MS

/**
 * Informative offset (publish + buffer). Boss worker no longer gates on this —
 * it polls on {@link TIBIA_BOSS_CHANCES_FETCH_CRON_UTC}.
 */
export const TIBIA_BOSS_CHANCES_FETCH_DELAY_AFTER_SERVER_SAVE_MS =
  TIBIAMAPS_KILL_STATS_PUBLISH_DELAY_AFTER_SERVER_SAVE_MS + 30 * MINUTE_MS

/**
 * UTC cron for tibiamaps kill-stats → boss chances. Short interval so we pick up
 * the repo soon after 04:00 / 04:30 / 05:00 Berlin publishes (no due window).
 */
export const TIBIA_BOSS_CHANCES_FETCH_CRON_UTC = '*/15 * * * *' as const

const BOSS_CHANCES_POLL_MS = 15 * MINUTE_MS

/**
 * @deprecated Boss chances always poll; kept for callers/tests that still import it.
 */
export function isBossChancesFetchDue(_nowMs: number = Date.now()): boolean {
  return true
}

/**
 * First daily Tibia **server save** instant on or after `auctionEnd` (ms).
 */
export function firstServerSaveUtcMsOnOrAfter(auctionEndMs: number): number {
  if (!Number.isFinite(auctionEndMs)) {
    return NaN
  }
  const next = nextServerSaveMs(auctionEndMs - 1)
  return next
}

/**
 * `true` when `auctionEnd` is strictly before `nowMs` (wall clock). Matches API `scope=historical`.
 */
export function isBazaarAuctionHistorical(auctionEndMs: number, nowMs: number = Date.now()): boolean {
  if (!Number.isFinite(auctionEndMs)) return false
  return nowMs > auctionEndMs
}

/** Next time kill statistics on Tibia.com should have rolled after `fromMs`. */
export function nextKillStatisticsReleaseUtcMs(fromMs: number = Date.now()): number {
  return nextEventAfterServerSave(fromMs, TIBIA_KILL_STATISTICS_DELAY_AFTER_SERVER_SAVE_MS)
}

/**
 * Next boss-chances poll slot (aligned to {@link TIBIA_BOSS_CHANCES_FETCH_CRON_UTC}).
 */
export function nextBossChancesFetchUtcMs(fromMs: number = Date.now()): number {
  return Math.floor(fromMs / BOSS_CHANCES_POLL_MS) * BOSS_CHANCES_POLL_MS + BOSS_CHANCES_POLL_MS
}
