import { achievementSlugForStorage } from '../achievementSlug'
import type { AchievementCatalogEntry, PublicWikiCatalog } from './wikiCatalogTypes'

/**
 * Resolves TibiaWiki achievement metadata for a storage slug.
 * Tries exact map/list match, then `achievementSlugForStorage(slug)` (handles casing/legacy shapes),
 * then case-insensitive slug match — so bazaar + wiki stay aligned when keys differ slightly.
 */
export function resolveAchievementCatalogEntry(
  catalog: PublicWikiCatalog | null,
  slug: string,
): AchievementCatalogEntry | undefined {
  if (!catalog?.achievements?.length) return undefined

  const byKey = (s: string) =>
    catalog.achievementBySlug?.[s] ?? catalog.achievements.find((a) => a.slug === s)

  let hit = byKey(slug)
  if (hit) return hit

  const canonical = achievementSlugForStorage(slug)
  if (canonical && canonical !== slug) {
    hit = byKey(canonical)
    if (hit) return hit
  }

  const lower = slug.toLowerCase()
  return catalog.achievements.find((a) => a.slug.toLowerCase() === lower)
}
