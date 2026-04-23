import type { RarityCatalogMetric } from '@tibiagram/shared'

/** Response shape of `GET /bazaar/rarity-snapshot`. */
export type DomainRarityPopulationSnapshot = {
  totalCharacters: number
  byMetric: Record<RarityCatalogMetric, Record<string, number>>
}
