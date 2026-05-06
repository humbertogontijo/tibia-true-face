import type { OutfitCatalogEntry, RarityCatalogMetric } from '@tibia-true-face/shared'
import {
  normalizeOutfitLookTypeIdForWikiMatch,
  outfitRarityExactCatalogSlugFromLookKey,
  outfitRarityFilterLookKeyFromWikiRow,
  outfitRarityPrimaryLookIdForRow,
  outfitRarityTintPrimaryMaleLookId,
  outfitRarityWikiRowForLookTypeId,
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
 * Population % for a **listing** outfit line (`lookTypeId` + raw Tibia addon `type`).
 * Addon **0** uses exact `rarity_catalog` key `tintPrimary:0` (base look only). Addon **1** / **2** / **3**
 * use **filter-tier** keys `filterLookKey:tier` (rebuild omits redundant `primary:1` / `primary:2`).
 * Type **3** uses min(population `:1`, population `:2`) with the same Mage/Summoner tint as
 * {@link outfitFilterCombinedRarityPct}.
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
  const g = bazaarOutfitRarityTintGender(sex)
  const rowForTint = outfitRarityWikiRowForLookTypeId(lookKey, wikiOutfits)

  function filterSlugForTintedRow(tier: 1 | 2): string | null {
    if (!rowForTint) return null
    const primary = outfitRarityPrimaryLookIdForRow(rowForTint)
    if (!primary) return null
    const tintPrimary = outfitRarityTintPrimaryMaleLookId(primary, g)
    const tintRow =
      wikiOutfits.find((o) => outfitRarityPrimaryLookIdForRow(o) === tintPrimary) ??
      rowForTint
    const filterBase = outfitRarityFilterLookKeyFromWikiRow(tintRow)
    return filterBase ? `${filterBase}:${tier}` : null
  }

  if (addon === 3) {
    const k1 = filterSlugForTintedRow(1)
    const k2 = filterSlugForTintedRow(2)
    if (!k1 || !k2) {
      return mergePopulationPct('outfit', displayKey, rarity?.outfit?.[displayKey]) ?? 0
    }
    const pct1 = mergePopulationPct('outfit', k1, rarity?.outfit?.[k1]) ?? 0
    const pct2 = mergePopulationPct('outfit', k2, rarity?.outfit?.[k2]) ?? 0
    return Math.min(pct1, pct2)
  }
  if (addon === 1 || addon === 2) {
    const fk = filterSlugForTintedRow(addon)
    if (!fk) {
      return mergePopulationPct('outfit', displayKey, rarity?.outfit?.[displayKey]) ?? 0
    }
    return mergePopulationPct('outfit', fk, rarity?.outfit?.[fk]) ?? 0
  }

  const exactSlug = outfitRarityExactCatalogSlugFromLookKey(displayKey, wikiOutfits)
  if (!exactSlug) {
    return mergePopulationPct('outfit', displayKey, rarity?.outfit?.[displayKey]) ?? 0
  }
  const parsed = parseOutfitExactAddonCatalogSlug(exactSlug)
  if (!parsed) return 0
  const tintPrimary = outfitRarityTintPrimaryMaleLookId(parsed.primary, g)
  const k = `${tintPrimary}:${parsed.rawAddon}`
  return mergePopulationPct('outfit', k, rarity?.outfit?.[k]) ?? 0
}
