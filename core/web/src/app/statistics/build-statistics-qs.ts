import type { BazaarVocationSlug, PointStatMetric, RarityCatalogMetric } from '@tibia-true-face/shared'
import { RARITY_CURATED_DOMAINS } from '@tibia-true-face/shared'

export const STATISTICS_LEADER_PAGE_SIZE = 25

export type StatisticsFocus = 'catalog' | 'points'

/** Build query string for /statistics (catalog domain vs point-stat distribution are mutually exclusive). */
export function buildStatisticsSearchParams(q: {
  focus: StatisticsFocus
  catalogDomain: RarityCatalogMetric
  stat: PointStatMetric
  world: string | null
  vocation: BazaarVocationSlug | null
  offset: number
}): string {
  const p = new URLSearchParams()
  if (q.focus === 'catalog') {
    p.set('focus', 'catalog')
    p.set('domain', q.catalogDomain)
    return p.toString()
  }
  p.set('focus', 'points')
  p.set('stat', q.stat)
  if (q.world) p.set('world', q.world)
  if (q.vocation) p.set('vocation', q.vocation)
  if (q.offset > 0) p.set('offset', String(q.offset))
  return p.toString()
}

export function parseCatalogDomainFromQuery(raw: string | undefined): RarityCatalogMetric | null {
  if (raw == null || raw === '') return null
  const t = raw.trim()
  return (RARITY_CURATED_DOMAINS as readonly string[]).includes(t) ? (t as RarityCatalogMetric) : null
}
