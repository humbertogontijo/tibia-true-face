import { resolveAchievementCatalogEntryById } from '@tibia-true-face/shared/catalog/achievementCatalogLookup'
import type { PublicWikiCatalog } from '@tibia-true-face/tibia-wiki'
import type {
  AchievementIdSourceRow,
  CharacterAchievementRow,
} from '@/lib/characterProfileTypes'

export { resolveAchievementCatalogEntryById as resolveAchievementCatalogEntry }

export function enrichAchievementRowsFromCatalog(
  rows: AchievementIdSourceRow[],
  catalog: PublicWikiCatalog | null,
): CharacterAchievementRow[] {
  return rows.map((r) => {
    const m = resolveAchievementCatalogEntryById(catalog, r.achievementId)
    return {
      achievementId: r.achievementId,
      source: r.source,
      displayName: m?.name ?? r.achievementId,
      description: m?.description ?? null,
      spoiler: m?.spoiler ?? null,
      grade: m?.grade ?? null,
      secret: m?.secret ?? false,
      points: m?.points ?? null,
      category: m?.category ?? 'misc',
    }
  })
}
