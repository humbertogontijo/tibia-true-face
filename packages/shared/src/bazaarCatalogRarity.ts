/**
 * Population % thresholds for bazaar catalog entries (achievements, mounts, outfits, …).
 * Aligns with UI tint tiers: lower % = rarer.
 */

export const BAZAAR_CATALOG_RARITY = {
  mythicMaxPopulationPct: 0.05,
  rareMaxPopulationPct: 0.35,
  uncommonMaxPopulationPct: 4,
} as const

/** Discrete bucket for a single catalog entry from its global population % (non-overlapping). */
export type BazaarCatalogDiscreteRarity = 'mythic' | 'rare' | 'uncommon' | 'wider'

/**
 * Classify global population % into mythic / rare / uncommon / wider using
 * {@link BAZAAR_CATALOG_RARITY} max-%-per-band rules (same as statistics `rarity_catalog` buckets).
 */
export function bazaarCatalogDiscreteRarityFromPopulationPct(
  populationPct: number,
): BazaarCatalogDiscreteRarity {
  const { mythicMaxPopulationPct, rareMaxPopulationPct, uncommonMaxPopulationPct } =
    BAZAAR_CATALOG_RARITY
  if (!Number.isFinite(populationPct)) return 'wider'
  if (populationPct <= mythicMaxPopulationPct) return 'mythic'
  if (populationPct <= rareMaxPopulationPct) return 'rare'
  if (populationPct <= uncommonMaxPopulationPct) return 'uncommon'
  return 'wider'
}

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

/** Comma-separated rarity bands (`mythic,rare`). */
export function parseBazaarCatalogRarityBandList(
  raw: string | undefined,
): BazaarCatalogRarityBand[] {
  if (!raw?.trim()) return []
  const out: BazaarCatalogRarityBand[] = []
  const seen = new Set<string>()
  for (const part of raw.split(',')) {
    const band = parseBazaarCatalogRarityBand(part)
    if (band && !seen.has(band)) {
      seen.add(band)
      out.push(band)
    }
  }
  return out
}

/** Widest cumulative % threshold when multiple bands are selected (OR inclusion). */
export function bazaarCatalogRarityBandListMaxPopulationPct(
  bands: readonly BazaarCatalogRarityBand[],
): number | null {
  if (bands.length === 0) return null
  return Math.max(...bands.map((b) => bazaarCatalogRarityBandMaxPopulationPct(b)))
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
