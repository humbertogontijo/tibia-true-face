export type CompareTab = 'achievements' | 'bestiary' | 'bosstiary' | 'quests' | 'completeness'

export type SortDir = 'asc' | 'desc'

export type AchievementSortKey =
  | 'name'
  | 'category'
  | 'grade'
  | 'points'
  | 'onA'
  | 'onB'
  | 'availability'
  | 'populationPct'
  | 'coOccurrencePct'
export type HuntSortKey = 'name' | 'sideA' | 'sideB' | 'populationPct'

/** Prefer TibiaWiki name; else auction display name; never lead with raw slug when a name exists. */
export function compendiumEntryDisplayName(
  slug: string,
  catalogLookup: (s: string) => string,
  displayNameA: string | null,
  displayNameB: string | null,
): string {
  const wiki = catalogLookup(slug)
  if (wiki !== slug) return wiki
  const fromAuction = (displayNameA ?? displayNameB ?? '').trim()
  if (fromAuction) return fromAuction
  return slug
}

export function sortByLocale(a: string, b: string): number {
  return a.localeCompare(b, undefined, { sensitivity: 'base' })
}

/** Lower step/kills first; null progress sorts last. */
export function compareCreatureProgress(
  a: { step: number; kills: number } | null,
  b: { step: number; kills: number } | null,
): number {
  if (!a && !b) return 0
  if (!a) return 1
  if (!b) return -1
  return a.step - b.step || a.kills - b.kills
}
