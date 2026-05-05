/**
 * Population % thresholds for bazaar catalog entries (achievements, mounts, outfits, …).
 * Aligns with UI tint tiers: lower % = rarer.
 */

export const BAZAAR_CATALOG_RARITY = {
  mythicMaxPopulationPct: 0.05,
  rareMaxPopulationPct: 0.35,
  uncommonMaxPopulationPct: 4,
} as const

export type BazaarCatalogRarityBand = 'mythic' | 'rare' | 'uncommon'

const BAZAAR_CATALOG_RARITY_BAND_SET = new Set<string>(['mythic', 'rare', 'uncommon'])

export function isBazaarCatalogRarityBand(s: string): s is BazaarCatalogRarityBand {
  return BAZAAR_CATALOG_RARITY_BAND_SET.has(s)
}

export function parseBazaarCatalogRarityBand(
  raw: string | undefined,
): BazaarCatalogRarityBand | null {
  if (!raw?.trim()) return null
  const t = raw.trim().toLowerCase()
  return isBazaarCatalogRarityBand(t) ? t : null
}

/**
 * Entries with global population % **at or below** this value match the band (and all rarer bands).
 * @example rare band includes mythic (stricter % cutoff).
 */
export function bazaarCatalogRarityBandMaxPopulationPct(
  band: BazaarCatalogRarityBand,
): number {
  switch (band) {
    case 'mythic':
      return BAZAAR_CATALOG_RARITY.mythicMaxPopulationPct
    case 'rare':
      return BAZAAR_CATALOG_RARITY.rareMaxPopulationPct
    case 'uncommon':
      return BAZAAR_CATALOG_RARITY.uncommonMaxPopulationPct
    default: {
      const _e: never = band
      return _e
    }
  }
}
