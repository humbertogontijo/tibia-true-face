import { MILLISECONDS_IN_DAY } from './timings'
import { getDateRelativeToSS } from '../../tibiaTimeZone'

/**
 * Cache SS-relative Berlin midnight ms for a wall timestamp.
 * Appearance timestamps from the kill-stats pipeline reuse the same noon-of-day
 * values across worlds, so this collapses nearly all timezone work when building
 * global distributions.
 */
const ssDayMsCache = new Map<number, number>()
const SS_DAY_MS_CACHE_MAX = 32_768

function ssDayMs(timestamp: number): number {
  const cached = ssDayMsCache.get(timestamp)
  if (cached !== undefined) return cached
  const day = getDateRelativeToSS(new Date(timestamp)).getTime()
  if (ssDayMsCache.size >= SS_DAY_MS_CACHE_MAX) {
    ssDayMsCache.clear()
  }
  ssDayMsCache.set(timestamp, day)
  return day
}

/**
 * Calendar day difference between two ms timestamps on Tibia SS-relative days.
 */
export function dayDiffBetween(
  currentTimestamp: number,
  nextTimestamp: number,
  abs = true,
): number {
  const dayDiff = (ssDayMs(nextTimestamp) - ssDayMs(currentTimestamp)) / MILLISECONDS_IN_DAY
  return abs ? Math.abs(dayDiff) : dayDiff
}
