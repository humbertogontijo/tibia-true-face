import { TIBIA_SERVER_SAVE_UTC_HOUR } from '../../tibiaDailySchedule'

/**
 * Exevo bazaar-scraper / shared-utils time helpers (for boss chance math compatibility).
 * Uses local-date strip like `shared-utils` `stripTime`, not UTC-only.
 */
export const SS_UTC_HOUR = TIBIA_SERVER_SAVE_UTC_HOUR

export const stripTime = (date = new Date()): Date =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate())

export const getDateRelativeToSS = (date = new Date()): Date => {
  const utcHour = date.getUTCHours()
  const relativeDate = new Date(date)
  if (utcHour < SS_UTC_HOUR) {
    relativeDate.setUTCDate(relativeDate.getUTCDate() - 1)
  }
  return stripTime(relativeDate)
}

/** ms timestamp at local midnight of the Tibia “server save”–relative calendar day. */
export function serverSaveDayTimestampMs(at: Date = new Date()): number {
  return +getDateRelativeToSS(at)
}

/**
 * `tomorrow` anchor used in exevo’s `calculateStats` (local calendar +1 from SS-relative day).
 */
export function chanceTomorrowTimestampMs(
  isTomorrow: boolean,
  at: Date = new Date(),
): number {
  const t = getDateRelativeToSS(at)
  if (isTomorrow) {
    t.setDate(t.getDate() + 1)
  }
  return +t
}
