/**
 * Central Tibia.com daily timings (UTC) used for bazaar and boss data.
 *
 * - **Server save** — 08:00 UTC; character bazaar actions (e.g. auction results) are applied then.
 *   Aligned with common references (e.g. 10:00 CET/CEST in Europe).
 * - **Kill statistics** on Tibia.com are published a fixed **duration after** that server save
 *   (not at a single clock time each day). See Tibia community write-ups — commonly cited
 *   as ~17h15 after server save.
 * - **Boss / kill-stat consumers** in this app run a short **buffer after** that publication
 *   (15 minutes) so the website has new numbers before we scrape.
 */

const HOUR_MS = 60 * 60 * 1000
const MINUTE_MS = 60 * 1000

/** Daily server save hour (UTC). */
export const TIBIA_SERVER_SAVE_UTC_HOUR = 8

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
 * UTC cron (minute hour dom month dow) matching {@link nextBossChancesFetchUtcMs} for Graphile
 * Worker crontab (always 01:30 UTC: server save + kill-stat delay + fetch buffer).
 */
export const TIBIA_BOSS_CHANCES_FETCH_CRON_UTC = '30 1 * * *' as const

/**
 * First daily Tibia **server save** instant (UTC) on or after `auctionEnd` (ms).
 * Used for schedules tied to server save; bazaar **current vs historical** listing split uses
 * wall-clock `auctionEnd` vs “now” instead (see {@link isBazaarAuctionHistorical}).
 */
export function firstServerSaveUtcMsOnOrAfter(auctionEndMs: number): number {
  if (!Number.isFinite(auctionEndMs)) {
    return NaN
  }
  const d = new Date(auctionEndMs)
  const y = d.getUTCFullYear()
  const m = d.getUTCMonth()
  const day = d.getUTCDate()
  let ss = Date.UTC(y, m, day, TIBIA_SERVER_SAVE_UTC_HOUR, 0, 0, 0)
  if (ss < auctionEndMs) {
    ss += 24 * HOUR_MS
  }
  return ss
}

/**
 * `true` when `auctionEnd` is strictly before `nowMs` (wall clock). Matches API `scope=historical`.
 * Non-finite `auctionEndMs` → false (treat as not historical).
 */
export function isBazaarAuctionHistorical(auctionEndMs: number, nowMs: number = Date.now()): boolean {
  if (!Number.isFinite(auctionEndMs)) return false
  return nowMs > auctionEndMs
}

function nextEventAfterServerSave(
  fromMs: number,
  offsetFromServerSaveMs: number,
): number {
  const out: number[] = []
  const start = new Date(fromMs)
  start.setUTCDate(start.getUTCDate() - 1)
  for (let d = 0; d < 6; d++) {
    const cur = new Date(start)
    cur.setUTCDate(start.getUTCDate() + d)
    const y = cur.getUTCFullYear()
    const mo = cur.getUTCMonth()
    const day = cur.getUTCDate()
    const ss = Date.UTC(y, mo, day, TIBIA_SERVER_SAVE_UTC_HOUR, 0, 0, 0)
    const t = ss + offsetFromServerSaveMs
    if (t > fromMs) out.push(t)
  }
  if (out.length === 0) {
    return fromMs + 24 * HOUR_MS
  }
  return Math.min(...out)
}

/** Next time kill statistics on Tibia.com should have rolled after `fromMs` (UTC). */
export function nextKillStatisticsReleaseUtcMs(fromMs: number = Date.now()): number {
  return nextEventAfterServerSave(fromMs, TIBIA_KILL_STATISTICS_DELAY_AFTER_SERVER_SAVE_MS)
}

/** When we should run the boss-chances / kill-stats scrape (15 minutes after the kill-stats update). */
export function nextBossChancesFetchUtcMs(fromMs: number = Date.now()): number {
  return nextEventAfterServerSave(fromMs, TIBIA_BOSS_CHANCES_FETCH_DELAY_AFTER_SERVER_SAVE_MS)
}
