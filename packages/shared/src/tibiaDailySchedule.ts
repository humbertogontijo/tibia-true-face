/**
 * Central Tibia.com daily timings used for bazaar and boss data.
 *
 * - **Server save** — 10:00 Europe/Berlin (CET/CEST).
 * - **Kill statistics** on Tibia.com are published a fixed duration after server save
 *   (commonly cited as ~17h15).
 * - **Boss / kill-stat consumers** run 15 minutes after that publication.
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
 * We fetch kill statistics (boss pipeline) this long after server save: kill-stats delay + 15m buffer.
 */
export const TIBIA_BOSS_CHANCES_FETCH_DELAY_AFTER_SERVER_SAVE_MS =
  TIBIA_KILL_STATISTICS_DELAY_AFTER_SERVER_SAVE_MS + 15 * MINUTE_MS

/**
 * UTC cron (minute hour dom month dow) — runs hourly; job gates on {@link isBossChancesFetchDue}.
 * Fixed `30 1 * * *` was wrong during CET (winter).
 */
export const TIBIA_BOSS_CHANCES_FETCH_CRON_UTC = '15 * * * *' as const

const BOSS_FETCH_GRACE_MS = 45 * MINUTE_MS

/** Whether `nowMs` is within the daily boss-chances fetch window. */
export function isBossChancesFetchDue(nowMs: number = Date.now()): boolean {
  const dueAt = nextBossChancesFetchUtcMs(nowMs - BOSS_FETCH_GRACE_MS)
  return nowMs >= dueAt && nowMs < dueAt + BOSS_FETCH_GRACE_MS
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

/** When we should run the boss-chances / kill-stats scrape (15 minutes after the kill-stats update). */
export function nextBossChancesFetchUtcMs(fromMs: number = Date.now()): number {
  return nextEventAfterServerSave(fromMs, TIBIA_BOSS_CHANCES_FETCH_DELAY_AFTER_SERVER_SAVE_MS)
}
