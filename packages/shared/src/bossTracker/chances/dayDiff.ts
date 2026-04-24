import { MILLISECONDS_IN_DAY } from './timings'

/**
 * Calendar day difference between two ms timestamps (exevo bazaar `dayDiffBetween`).
 */
export function dayDiffBetween(
  currentTimestamp: number,
  nextTimestamp: number,
  abs = true,
): number {
  const dayDiff = (nextTimestamp - currentTimestamp) / MILLISECONDS_IN_DAY
  return abs ? Math.abs(dayDiff) : dayDiff
}
