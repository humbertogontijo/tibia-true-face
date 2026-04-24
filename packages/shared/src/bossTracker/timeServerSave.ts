/** Tibia "server save" is 8:00 UTC; date relative to that cut (same as exevo getDateRelativeToSS). */
const SS_UTC_HOUR = 8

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
