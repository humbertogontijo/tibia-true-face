import type { RarityCatalogMetric } from '@tibia-true-face/shared'

/** Response shape of `GET /bazaar/rarity-snapshot`. */
export type DomainRarityPopulationSnapshot = {
  totalCharacters: number
  byMetric: Record<RarityCatalogMetric, Record<string, number>>
}
