import type { RarityCatalogMetric } from '../bazaarListQuery'
import {
  resolveAchievementCatalogEntryById,
} from './achievementCatalogLookup'
import {
  outfitRarityWikiRowForLookTypeId,
  parseOutfitExactAddonCatalogSlug,
  parseOutfitRaritySlug,
} from './outfitRaritySlug'
import {
  resolveQuestCatalogEntryForAuctionKey,
} from './questCatalogLookup'
import type { MountCatalogEntry, OutfitCatalogEntry, PublicWikiCatalog } from './wikiCatalogTypes'
import { bazaarMountRaritySlug, bazaarTradeItemKey } from './wikiCatalogTypes'

function itemRarityCatalogSlugDisplayName(
  slug: string,
  items: PublicWikiCatalog['items'],
): string {
  const byKey = items.find((it) => bazaarTradeItemKey(it) === slug)
  if (byKey) return byKey.name
  const lower = slug.toLowerCase()
  const bySlug = items.find((it) => it.slug === slug || it.slug.toLowerCase() === lower)
  if (bySlug) return bySlug.name
  const byId = items.find((it) => it.itemid?.trim() === slug)
  if (byId) return byId.name
  return slug
}

function outfitRarityCatalogSlugDisplayName(
  slug: string,
  wikiOutfits: readonly OutfitCatalogEntry[],
): string {
  const exact = parseOutfitExactAddonCatalogSlug(slug)
  if (exact) {
    const row = outfitRarityWikiRowForLookTypeId(exact.primary, wikiOutfits)
    if (row) return `${row.name} · addon ${exact.rawAddon}`
    return slug
  }
  const parsed = parseOutfitRaritySlug(slug)
  if (parsed) {
    const uniqueIds = [...new Set(parsed.lookTypeIds)]
    const row =
      uniqueIds.length === 1
        ? outfitRarityWikiRowForLookTypeId(uniqueIds[0], wikiOutfits)
        : wikiOutfits.find((o) => {
            const m = o.male_id?.trim()
            const f = o.female_id?.trim()
            if (!m || !f) return false
            const want = new Set(uniqueIds)
            return want.has(m) && want.has(f) && want.size === uniqueIds.length
          })
    if (row) return `${row.name} · tier ${parsed.tier}`
  }
  return slug
}

function mountRarityCatalogSlugDisplayName(
  slug: string,
  mounts: readonly MountCatalogEntry[],
): string {
  for (const m of mounts) {
    const rs = bazaarMountRaritySlug(m)
    if (rs === slug) return m.name
  }
  for (const m of mounts) {
    if (m.mount_client_ids.some((id) => id === slug)) return m.name
  }
  return slug
}

/**
 * TibiaWiki display name for a `rarity_catalog` row, when the wiki catalog is available.
 * Falls back to the raw storage slug.
 */
export function displayNameForRarityCatalogEntry(
  metric: RarityCatalogMetric,
  slug: string,
  catalog: PublicWikiCatalog | null,
): string {
  if (!catalog) return slug
  switch (metric) {
    case 'achievement':
      return resolveAchievementCatalogEntryById(catalog, slug)?.name ?? slug
    case 'bestiary': {
      const lower = slug.toLowerCase()
      const b = catalog.bestiary.find((x) => x.slug === slug || x.slug.toLowerCase() === lower)
      return b?.name ?? slug
    }
    case 'bosstiary': {
      const lower = slug.toLowerCase()
      const b = catalog.bosstiary.find((x) => x.slug === slug || x.slug.toLowerCase() === lower)
      return b?.name ?? slug
    }
    case 'quest':
      return resolveQuestCatalogEntryForAuctionKey(catalog, slug)?.name ?? slug
    case 'item':
      return itemRarityCatalogSlugDisplayName(slug, catalog.items)
    case 'outfit':
      return outfitRarityCatalogSlugDisplayName(slug, catalog.outfits)
    case 'mount':
      return mountRarityCatalogSlugDisplayName(slug, catalog.mounts)
    default:
      return slug
  }
}
