import type { BazaarVocationSlug, PointStatMetric } from '@tibia-true-face/shared'

export const STATISTICS_LEADER_PAGE_SIZE = 25

/** Build query string for /statistics deep links (stat, world, vocation, offset). */
export function buildStatisticsSearchParams(q: {
  stat: PointStatMetric
  world: string | null
  vocation: BazaarVocationSlug | null
  offset: number
}): string {
  const p = new URLSearchParams()
  p.set('stat', q.stat)
  if (q.world) p.set('world', q.world)
  if (q.vocation) p.set('vocation', q.vocation)
  if (q.offset > 0) p.set('offset', String(q.offset))
  return p.toString()
}
