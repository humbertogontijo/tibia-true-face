import { defaultBazaarListFilters, type BazaarListFilters } from '@/lib/bazaar-auctions-query'

/** Radix accordion item `value`s for bazaar advanced filters */
export type BazaarAccordionItemValue =
  | 'bidSort'
  | 'stats'
  | 'accomplishments'
  | 'outfits'
  | 'mounts'
  | 'quests'
  | 'featured'

const D = defaultBazaarListFilters

function nonempty(s: string): boolean {
  return s.trim().length > 0
}

function arraysDiffer(
  a: readonly string[],
  b: readonly string[],
): boolean {
  if (a.length !== b.length) return true
  const setB = new Set(b)
  return a.some((x) => !setB.has(x))
}

/** Used once on mount for `<Accordion defaultValue>` */
export function bazaarAccordionDefaultOpen(filters: BazaarListFilters): BazaarAccordionItemValue[] {
  const open: BazaarAccordionItemValue[] = ['bidSort', 'stats']
  if (bazaarAccomplishmentsSectionDirty(filters)) open.push('accomplishments')
  return open
}

export function bazaarAccomplishmentsSectionDirty(f: BazaarListFilters): boolean {
  return (
    nonempty(f.minAchievementPoints) ||
    nonempty(f.maxAchievementPoints) ||
    nonempty(f.minCharmPoints) ||
    nonempty(f.maxCharmPoints) ||
    nonempty(f.minBossPoints) ||
    nonempty(f.maxBossPoints) ||
    f.achievementSlugs.length > 0 ||
    f.bestiarySlugs.length > 0 ||
    f.bosstiarySlugs.length > 0 ||
    nonempty(f.minRareAchievements) ||
    nonempty(f.achievementRarity)
  )
}

export function bazaarBidSortSectionDirty(f: BazaarListFilters): boolean {
  return nonempty(f.minBid) || nonempty(f.maxBid) || f.sort.trim() !== D.sort
}

export function bazaarStatsSectionDirty(f: BazaarListFilters): boolean {
  return (
    nonempty(f.q) ||
    nonempty(f.world) ||
    nonempty(f.vocation) ||
    nonempty(f.minLevel) ||
    nonempty(f.maxLevel) ||
    nonempty(f.minAnimusMasteries) ||
    nonempty(f.maxAnimusMasteries) ||
    nonempty(f.skillKey) ||
    nonempty(f.minSkill) ||
    nonempty(f.maxSkill) ||
    f.battleyeFilter !== D.battleyeFilter ||
    arraysDiffer(f.transferTypes, D.transferTypes)
  )
}

export function bazaarOutfitsSectionDirty(f: BazaarListFilters): boolean {
  return (
    f.outfitKeys.length > 0 ||
    f.storeOutfitKeys.length > 0 ||
    nonempty(f.minRareOutfits) ||
    nonempty(f.outfitRarity) ||
    f.outfitGender !== D.outfitGender
  )
}

export function bazaarMountsSectionDirty(f: BazaarListFilters): boolean {
  return (
    f.mountIds.length > 0 ||
    f.storeMountIds.length > 0 ||
    nonempty(f.minRareMounts) ||
    nonempty(f.mountRarity)
  )
}

export function bazaarQuestsSectionDirty(f: BazaarListFilters): boolean {
  return f.questKeys.length > 0
}

export function bazaarFeaturedSectionDirty(f: BazaarListFilters): boolean {
  return f.featuredItemKeys.length > 0
}

export function bazaarDirtyAccordionSections(
  f: BazaarListFilters,
): BazaarAccordionItemValue[] {
  const out: BazaarAccordionItemValue[] = []
  if (bazaarBidSortSectionDirty(f)) out.push('bidSort')
  if (bazaarStatsSectionDirty(f)) out.push('stats')
  if (bazaarAccomplishmentsSectionDirty(f)) out.push('accomplishments')
  if (bazaarOutfitsSectionDirty(f)) out.push('outfits')
  if (bazaarMountsSectionDirty(f)) out.push('mounts')
  if (bazaarQuestsSectionDirty(f)) out.push('quests')
  if (bazaarFeaturedSectionDirty(f)) out.push('featured')
  return out
}
