/**
 * Tibia bazaar HTTP pacing for list vs detail requests.
 *
 * Normal: 1000ms between list pages, 1500ms between detail AJAX steps.
 * Fast (server-save hour in Europe/Berlin): 500ms for both.
 */

import {
  isBerlinServerSaveHour,
  mostRecentServerSaveMs,
  nextServerSaveMs,
  TIBIA_SERVER_SAVE_UTC_HOUR,
} from './tibiaTimeZone'

const MINUTE_MS = 60_000

export { TIBIA_SERVER_SAVE_UTC_HOUR }

/**
 * Skip work from 15 minutes before until 5 minutes after daily server save (10:00 Berlin).
 */
export function isWithinBazaarServerSaveBlockout(nowMs: number = Date.now()): boolean {
  const past = mostRecentServerSaveMs(nowMs)
  const upcoming = nextServerSaveMs(nowMs)
  for (const ss of [past, upcoming]) {
    const ssMinRange = ss - 15 * MINUTE_MS
    const ssMaxRange = ss + 5 * MINUTE_MS
    if (nowMs > ssMinRange && nowMs < ssMaxRange) return true
  }
  return false
}

export function bazaarScrapeFastHour(nowMs: number = Date.now()): boolean {
  return isBerlinServerSaveHour(nowMs)
}

/** List pages: `fast ? 500 : 1000` */
export function bazaarListPageDelayMs(nowMs: number = Date.now()): number {
  return bazaarScrapeFastHour(nowMs) ? 500 : 1000
}

/** Auction detail tab loads: `fast ? 500 : 1500` */
export function bazaarDetailRequestDelayMs(nowMs: number = Date.now()): number {
  return bazaarScrapeFastHour(nowMs) ? 500 : 1500
}
