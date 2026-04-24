import { TIBIA_SERVER_SAVE_UTC_HOUR } from '../tibiaDailySchedule'

const SS_UTC_HOUR = TIBIA_SERVER_SAVE_UTC_HOUR

const stripTime = (date: Date): Date =>
  new Date(
    Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth(),
      date.getUTCDate(),
    ),
  )

export function getDateRelativeToSS(date: Date = new Date()): Date {
  const utcHour = date.getUTCHours()
  const relativeDate = new Date(date)
  if (utcHour < SS_UTC_HOUR) {
    relativeDate.setUTCDate(relativeDate.getUTCDate() - 1)
  }
  return stripTime(relativeDate)
}
