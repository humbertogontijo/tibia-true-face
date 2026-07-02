import { MILLISECONDS_IN_DAY } from './timings'
import { getDateRelativeToSS } from '../../tibiaTimeZone'

/**
 * Calendar day difference between two ms timestamps on Tibia SS-relative days.
 */
export function dayDiffBetween(
  currentTimestamp: number,
  nextTimestamp: number,
  abs = true,
): number {
  const currentDay = getDateRelativeToSS(new Date(currentTimestamp)).getTime()
  const nextDay = getDateRelativeToSS(new Date(nextTimestamp)).getTime()
  const dayDiff = (nextDay - currentDay) / MILLISECONDS_IN_DAY
  return abs ? Math.abs(dayDiff) : dayDiff
}
