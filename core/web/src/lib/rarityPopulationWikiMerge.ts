import type { PublicWikiCatalog } from '@tibia-true-face/tibia-wiki'
import type { RarityCatalogMetric } from '@tibia-true-face/shared'
import {
  bazaarItemTradeRarityEligible,
  bazaarMountRaritySlug,
  bazaarTradeItemKey,
  wikiTradeOutfitExactAddonRaritySlugs,
  wikiTradeOutfitRaritySlugs,
} from '@tibia-true-face/shared'
import type { DomainRarityPopulationSnapshot } from '@/lib/domain-rarity-population-types'

function tradeOutfits(catalog: PublicWikiCatalog) {
  return catalog.outfits.filter((o) => o.bought !== true)
}

/** All TibiaWiki catalog keys for a metric (for defaulting missing `rarity_catalog` rows to 0%). */
export function collectWikiKeysForRarityMetric(
  metric: RarityCatalogMetric,
  catalog: PublicWikiCatalog | null,
): string[] {
  if (!catalog) return []
  switch (metric) {
    case 'achievement':
      return catalog.achievements.map((a) => a.slug)
    case 'bestiary':
      return catalog.bestiary.map((b) => b.slug)
    case 'bosstiary':
      return catalog.bosstiary.map((b) => b.slug)
    case 'quest':
      return catalog.quests.map((q) => q.slug)
    case 'item': {
      const keys = new Set<string>()
      for (const i of catalog.items) {
        if (!bazaarItemTradeRarityEligible(i)) continue
        const k = bazaarTradeItemKey(i)
        if (k) keys.add(k)
      }
      return [...keys]
    }
    case 'mount':
      return catalog.mounts
        .filter((m) => m.bought !== true)
        .map((m) => bazaarMountRaritySlug(m))
        .filter((x): x is string => Boolean(x))
    case 'outfit':
      return [
        ...wikiTradeOutfitRaritySlugs(tradeOutfits(catalog)),
        ...wikiTradeOutfitExactAddonRaritySlugs(tradeOutfits(catalog)),
      ]
    default: {
      const _x: never = metric
      return _x
    }
  }
}

/**
 * Union of API snapshot keys and wiki keys; any slug without a snapshot row is **0** (no holders / not in `rarity_catalog`).
 */
export function mergeRarityPopulationWithWikiZeros(
  snapshot: DomainRarityPopulationSnapshot,
  metric: RarityCatalogMetric,
  wikiCatalog: PublicWikiCatalog | null,
): Record<string, number> {
  const base = snapshot.byMetric[metric] ?? {}
  const wikiKeys = collectWikiKeysForRarityMetric(metric, wikiCatalog)
  const keys =
    metric === 'item'
      ? new Set(wikiKeys)
      : new Set([...Object.keys(base), ...wikiKeys])
  const out: Record<string, number> = {}
  for (const k of keys) {
    const v = base[k]
    out[k] = typeof v === 'number' && !Number.isNaN(v) ? v : 0
  }
  return out
}
