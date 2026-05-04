import { resolveAchievementCatalogEntry } from '@tibia-true-face/shared/catalog/achievementCatalogLookup'
import type { PublicWikiCatalog } from '@tibia-true-face/tibia-wiki'
import type {
  AchievementSlugSourceRow,
  CharacterAchievementRow,
} from '@/lib/characterProfileTypes'

export { resolveAchievementCatalogEntry }

export function enrichAchievementRowsFromCatalog(
  rows: AchievementSlugSourceRow[],
  catalog: PublicWikiCatalog | null,
): CharacterAchievementRow[] {
  return rows.map((r) => {
    const m = resolveAchievementCatalogEntry(catalog, r.slug)
    return {
      slug: r.slug,
      source: r.source,
      displayName: m?.name ?? r.slug,
      description: m?.description ?? null,
      spoiler: m?.spoiler ?? null,
      grade: m?.grade ?? null,
      secret: m?.secret ?? false,
      points: m?.points ?? null,
      category: m?.category ?? 'misc',
    }
  })
}
