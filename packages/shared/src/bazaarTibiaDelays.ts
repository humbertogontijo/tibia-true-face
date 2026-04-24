/**
 * Tibia bazaar HTTP pacing for list vs detail requests.
 *
 * Normal: 1000ms between list pages, 1500ms between detail AJAX steps.
 * Fast (UTC server-save hour): 500ms for both (`TIBIA_SERVER_SAVE_UTC_HOUR`).
 */

import { TIBIA_SERVER_SAVE_UTC_HOUR } from './tibiaDailySchedule'

const MINUTE_MS = 60_000

export { TIBIA_SERVER_SAVE_UTC_HOUR }

/**
 * Skip work from 15 minutes before until 5 minutes after daily server save
 * (UTC `TIBIA_SERVER_SAVE_UTC_HOUR`).
 */
export function isWithinBazaarServerSaveBlockout(nowMs: number = Date.now()): boolean {
  const d = new Date(nowMs)
  const ss = Date.UTC(
    d.getUTCFullYear(),
    d.getUTCMonth(),
    d.getUTCDate(),
    TIBIA_SERVER_SAVE_UTC_HOUR,
    0,
    0,
    0,
  )
  const ssMinRange = ss - 15 * MINUTE_MS
  const ssMaxRange = ss + 5 * MINUTE_MS
  return nowMs > ssMinRange && nowMs < ssMaxRange
}

export function bazaarScrapeFastHour(): boolean {
  return new Date().getUTCHours() === TIBIA_SERVER_SAVE_UTC_HOUR
}

/** List pages: `fast ? 500 : 1000` */
export function bazaarListPageDelayMs(): number {
  return bazaarScrapeFastHour() ? 500 : 1000
}

/** Auction detail tab loads: `fast ? 500 : 1500` */
export function bazaarDetailRequestDelayMs(): number {
  return bazaarScrapeFastHour() ? 500 : 1500
}
