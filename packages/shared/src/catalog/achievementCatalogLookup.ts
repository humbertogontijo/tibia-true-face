import {
  achievementSlugForStorage,
  normalizeAchievementTitleForSlug,
} from '../achievementSlug'
import type { AchievementCatalogEntry, PublicWikiCatalog } from './wikiCatalogTypes'

/**
 * Resolves TibiaWiki achievement metadata for a storage slug.
 * Used internally for wiki catalog keys (exclusive groups, points corrections).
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

/** Resolve TibiaWiki achievement metadata by Tibia client achievement id. */
export function resolveAchievementCatalogEntryById(
  catalog: PublicWikiCatalog | null,
  achievementId: string,
): AchievementCatalogEntry | undefined {
  if (!catalog?.achievements?.length) return undefined
  const id = achievementId.trim()
  if (!id) return undefined
  return (
    catalog.achievementById?.[id] ??
    catalog.achievements.find((a) => a.achievementId === id)
  )
}

function achievementIdForWikiSlug(
  catalog: PublicWikiCatalog | null,
  slug: string,
): string | undefined {
  const id = resolveAchievementCatalogEntry(catalog, slug)?.achievementId?.trim()
  return id || undefined
}

/** Keep only tokens that resolve to a known Tibia client achievement id. */
export function filterValidAchievementIds(
  catalog: PublicWikiCatalog | null,
  tokens: readonly string[],
): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of tokens) {
    const token = String(raw).trim()
    if (!token) continue
    const id = resolveAchievementCatalogEntryById(catalog, token)?.achievementId?.trim()
    if (!id || seen.has(id)) continue
    seen.add(id)
    out.push(id)
  }
  return out
}

/** Bazaar achievement table cell text → Tibia client achievement id (via wiki catalog). */
export function resolveAchievementIdForAuctionTitle(
  catalog: PublicWikiCatalog | null,
  title: string,
): string | undefined {
  const slug = achievementSlugForStorage(normalizeAchievementTitleForSlug(title))
  return achievementIdForWikiSlug(catalog, slug)
}
