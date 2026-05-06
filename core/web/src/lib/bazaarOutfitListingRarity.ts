import type { OutfitCatalogEntry, RarityCatalogMetric } from '@tibia-true-face/shared'
import {
  normalizeOutfitLookTypeIdForWikiMatch,
  outfitRarityExactCatalogSlugFromLookKey,
  outfitRarityTintPrimaryMaleLookId,
  parseOutfitExactAddonCatalogSlug,
} from '@tibia-true-face/shared'
import type { PublicCharacter } from '@/lib/characterProfileTypes'

function bazaarOutfitRarityTintGender(sex: string | null): 'male' | 'female' {
  return sex?.trim().toLowerCase() === 'female' ? 'female' : 'male'
}

export type MergedPopulationPctGetter = (
  metric: RarityCatalogMetric,
  key: string | null | undefined,
  primary: number | null | undefined,
) => number | undefined

/**
 * Population % for a **listing** outfit line (`lookTypeId` + raw Tibia addon `type`), using
 * **exact-addon** `rarity_catalog` keys (`primary.e.N`) and Mage/Summoner tint from character sex.
 */
export function bazaarOutfitListingPopulationPct(
  lookTypeId: string,
  rawAddonType: number,
  rarity: PublicCharacter['rarityPopulationPcts'] | undefined,
  mergePopulationPct: MergedPopulationPctGetter,
  wikiOutfits: readonly OutfitCatalogEntry[],
  sex: string | null,
): number {
  const lookKey = normalizeOutfitLookTypeIdForWikiMatch(lookTypeId.trim())
  const addonN = Number(rawAddonType)
  const addon =
    Number.isFinite(addonN) ? Math.min(3, Math.max(0, Math.trunc(addonN))) : null
  if (addon === null) {
    return mergePopulationPct(
      'outfit',
      `${lookKey}:${rawAddonType}`,
      rarity?.outfit?.[`${lookKey}:${rawAddonType}`],
    ) ?? 0
  }
  const displayKey = `${lookKey}:${addon}`
  const exactSlug = outfitRarityExactCatalogSlugFromLookKey(displayKey, wikiOutfits)
  if (!exactSlug) {
    return mergePopulationPct('outfit', displayKey, rarity?.outfit?.[displayKey]) ?? 0
  }
  const parsed = parseOutfitExactAddonCatalogSlug(exactSlug)
  if (!parsed) return 0
  const tintPrimary = outfitRarityTintPrimaryMaleLookId(
    parsed.primary,
    bazaarOutfitRarityTintGender(sex),
  )
  const k = `${tintPrimary}.e.${parsed.rawAddon}`
  return mergePopulationPct('outfit', k, rarity?.outfit?.[k]) ?? 0
}
