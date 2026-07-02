import {
  getDateRelativeToSS,
  serverSaveDayTimestampMs,
  TIBIA_SERVER_SAVE_UTC_HOUR,
} from '../../tibiaTimeZone'

/**
 * Exevo bazaar-scraper / shared-utils time helpers (for boss chance math compatibility).
 * Uses Europe/Berlin server-save-relative calendar days.
 */
export const SS_UTC_HOUR = TIBIA_SERVER_SAVE_UTC_HOUR

export { getDateRelativeToSS, serverSaveDayTimestampMs }

/**
 * `tomorrow` anchor used in exevo’s `calculateStats` (SS-relative day +1).
 */
export function chanceTomorrowTimestampMs(
  isTomorrow: boolean,
  at: Date = new Date(),
): number {
  const base = getDateRelativeToSS(at)
  if (isTomorrow) {
    return base.getTime() + 24 * 60 * 60 * 1000
  }
  return base.getTime()
}

/** @deprecated Use {@link serverSaveDayTimestampMs}. */
export const stripTime = (date = new Date()): Date => getDateRelativeToSS(date)
