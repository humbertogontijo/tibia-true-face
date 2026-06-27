/** Query params for `/bazaar/auctions` (shared by SSR page and client refetch). */

import {
  BAZAAR_AUCTION_SORT_LEGACY,
  BAZAAR_AUCTION_SORT_VALUES,
  BAZAAR_SLUG_FILTER_LIMIT,
  parseBazaarKeyFilterList,
  parseBazaarSlugFilterList,
  parseBazaarCatalogRarityBandList,
  serializeBazaarSlugList as serializeBazaarSlugListShared,
  type BazaarAuctionSortValue,
  type BazaarCatalogRarityBand,
  type BazaarVocationSlug,
  parseBazaarSkillFilterKeyList,
  parseBazaarVocationSlugList,
  type BazaarSkillFilterKey,
} from '@tibia-true-face/shared'
import { filterValidAchievementIds } from '@tibia-true-face/shared/catalog/achievementCatalogLookup'
import type { PublicWikiCatalog } from '@tibia-true-face/tibia-wiki'
import {
  BAZAAR_TRANSFER_TYPE_FILTERS,
  normalizeTransferTypeFilterToken,
  type BazaarTransferTypeFilter,
} from '@tibia-true-face/tibia-data'

export type { BazaarAuctionSortValue, BazaarVocationSlug }

export { BAZAAR_AUCTION_SORT_LEGACY, BAZAAR_AUCTION_SORT_VALUES, BAZAAR_SLUG_FILTER_LIMIT }

/** Matches bazaar grid page size; API uses the same for `limit` + `offset` pagination. */
export const BAZAAR_LIST_PAGE_SIZE = 20

/** BattlEye world type tokens (empty selection = no filter). */
export type BazaarBattleyeType = 'release' | 'dated'

/** Character sex filter tokens (empty selection = no filter). */
export type BazaarOutfitGenderFilter = 'male' | 'female'

/** Gender for outfit rarity ring tint in wiki picks (`any` when both/neither sex is selected). */
export type BazaarOutfitGender = BazaarOutfitGenderFilter | 'any'

export function bazaarOutfitGenderTintFromGenders(
  genders: readonly BazaarOutfitGenderFilter[],
): BazaarOutfitGender {
  if (genders.length === 1) return genders[0]
  return 'any'
}

/**
 * Normalizes a comma-separated slug list from the URL (achievement / bestiary / bosstiary filters).
 */
export function parseBazaarSlugListParam(raw: string, max = BAZAAR_SLUG_FILTER_LIMIT): string[] {
  return parseBazaarSlugFilterList(raw, { max, decodeUri: true })
}

export function serializeBazaarSlugList(slugs: readonly string[]): string {
  return serializeBazaarSlugListShared(slugs)
}

/** Keep `world` only when it appears in the TibiaData worlds list (from `worlds.json`). */
export function sanitizeBazaarWorldFilter(
  world: string,
  validWorlds: ReadonlySet<string>,
): string {
  const t = world.trim()
  if (!t) return ''
  return validWorlds.has(t) ? t : ''
}

const sortSet = new Set<string>(BAZAAR_AUCTION_SORT_VALUES)

export type BazaarViewTab = 'current' | 'historical'

/** Tibia Data `battleye_date`: `release` (green) vs dated worlds (yellow). Legacy single-select alias. */
export type BazaarBattleyeFilter = 'any' | BazaarBattleyeType

export type BazaarListFilters = {
  sort: string
  world: string
  q: string
  vocations: BazaarVocationSlug[]
  minLevel: string
  maxLevel: string
  minBid: string
  maxBid: string
  /** Minimum achievement points. */
  minAchievementPoints: string
  /** Maximum achievement points. */
  maxAchievementPoints: string
  /** Minimum boss points. */
  minBossPoints: string
  /** Maximum boss points. */
  maxBossPoints: string
  /** Minimum charm points. */
  minCharmPoints: string
  /** Maximum charm points. */
  maxCharmPoints: string
  /** Minimum animus masteries count. */
  minAnimusMasteries: string
  /** Maximum animus masteries count. */
  maxAnimusMasteries: string
  /** Skill columns from `characters.skills` JSON (empty = do not filter by skill value). */
  skillKeys: BazaarSkillFilterKey[]
  /** Min skill value for selected {@link skillKeys} (OR across keys). */
  minSkill: string
  /** Max skill value for selected {@link skillKeys} (OR across keys). */
  maxSkill: string
  /** BattlEye world types to include (OR). Empty = no filter. */
  battleyeTypes: BazaarBattleyeType[]
  /**
   * Tibia Data `transfer_type` values to include (OR). Empty = no filter.
   * `regular` = world transfer available.
   */
  transferTypes: BazaarTransferTypeFilter[]
  /** Must have every listed Tibia client achievement id (AND). */
  achievementIds: string[]
  /** Must have every listed bestiary creature slug. */
  bestiarySlugs: string[]
  /** Must have every listed bosstiary boss slug. */
  bosstiarySlugs: string[]
  /** Must have every listed quest line (exact key, AND). */
  questKeys: string[]
  /** Must have every listed character item key (AND). */
  characterItemKeys: string[]
  /**
   * Must own every listed outfit variant (AND). Keys are `look_type_id:tier` or
   * `male_id|female_id:tier` when both exist (tier 0–3). Parsed like quest keys (commas).
   * Trade/unlocked outfits only (`auction_outfits`); use {@link storeOutfitKeys} for store.
   */
  outfitKeys: string[]
  /** Store-only outfit variants (`auction_store_outfits`); same key shape as {@link outfitKeys}. */
  storeOutfitKeys: string[]
  /** Must own every listed mount id from Tibia mount list (AND); regular mounts only. */
  mountIds: string[]
  /** Store-only mounts (`auction_store_mounts`). */
  storeMountIds: string[]
  /** Minimum count of trade outfits at or above selected global rarity (tier-0 combined %). */
  minRareOutfits: string
  /** Rarity bands for {@link minRareOutfits} (`mythic` / `rare` / `uncommon`). */
  outfitRarities: BazaarCatalogRarityBand[]
  /** Filters by character sex when selected; empty omits that filter. Rarity tint uses {@link bazaarOutfitGenderTintFromGenders}. */
  outfitGenders: BazaarOutfitGenderFilter[]
  minRareMounts: string
  mountRarities: BazaarCatalogRarityBand[]
  minRareAchievements: string
  achievementRarities: BazaarCatalogRarityBand[]
}

/** Sort field in the UI — matches DB column names (see `sort=` on `/bazaar/auctions`). */
export type BazaarSortField =
  | 'auction_end'
  | 'level'
  | 'bid_value'
  | 'character_name'
  | 'updated_at'
  | 'achievement_points'
  | 'boss_points'
  | 'charm_points_total'

export type BazaarSortDir = 'asc' | 'desc'

export const bazaarSortFieldOptions: { value: BazaarSortField; label: string }[] = [
  { value: 'auction_end', label: 'Auction end' },
  { value: 'level', label: 'Level' },
  { value: 'bid_value', label: 'Current bid' },
  { value: 'achievement_points', label: 'Achievement points' },
  { value: 'boss_points', label: 'Boss points' },
  { value: 'charm_points_total', label: 'Charm points' },
  { value: 'character_name', label: 'Name' },
  { value: 'updated_at', label: 'Updated' },
]

export function bazaarSortOrderOptions(
  field: BazaarSortField,
): { value: BazaarSortDir; label: string }[] {
  switch (field) {
    case 'auction_end':
      return [
        { value: 'asc', label: 'Soonest first' },
        { value: 'desc', label: 'Latest end first' },
      ]
    case 'level':
      return [
        { value: 'asc', label: 'Low → high' },
        { value: 'desc', label: 'High → low' },
      ]
    case 'bid_value':
      return [
        { value: 'asc', label: 'Low → high' },
        { value: 'desc', label: 'High → low' },
      ]
    case 'achievement_points':
    case 'boss_points':
    case 'charm_points_total':
      return [
        { value: 'desc', label: 'High → low' },
        { value: 'asc', label: 'Low → high' },
      ]
    case 'character_name':
      return [
        { value: 'asc', label: 'A → Z' },
        { value: 'desc', label: 'Z → A' },
      ]
    case 'updated_at':
      return [
        { value: 'desc', label: 'Newest first' },
        { value: 'asc', label: 'Oldest first' },
      ]
  }
}

const sortFieldRe =
  /^(auction_end|level|bid_value|character_name|updated_at|achievement_points|boss_points|charm_points_total)_(asc|desc)$/

export function parseBazaarSort(sort: string): { field: BazaarSortField; order: BazaarSortDir } {
  const normalized = BAZAAR_AUCTION_SORT_LEGACY[sort] ?? sort
  const m = normalized.match(sortFieldRe)
  if (m) {
    return { field: m[1] as BazaarSortField, order: m[2] as BazaarSortDir }
  }
  return { field: 'auction_end', order: 'asc' }
}

export function composeBazaarSort(field: BazaarSortField, order: BazaarSortDir): string {
  return `${field}_${order}`
}

/** Default rarity band when a min rare count is set without an explicit band (widest tier). */
export const BAZAAR_DEFAULT_RARE_COUNT_BAND: BazaarCatalogRarityBand = 'uncommon'

function applyDefaultRareBandsForMinCounts(f: BazaarListFilters): BazaarListFilters {
  let next = f
  if (f.minRareAchievements.trim() && f.achievementRarities.length === 0) {
    next = { ...next, achievementRarities: [BAZAAR_DEFAULT_RARE_COUNT_BAND] }
  }
  if (f.minRareMounts.trim() && f.mountRarities.length === 0) {
    next = { ...next, mountRarities: [BAZAAR_DEFAULT_RARE_COUNT_BAND] }
  }
  if (f.minRareOutfits.trim() && f.outfitRarities.length === 0) {
    next = { ...next, outfitRarities: [BAZAAR_DEFAULT_RARE_COUNT_BAND] }
  }
  return next
}

export const defaultBazaarListFilters: BazaarListFilters = {
  sort: 'auction_end_asc',
  world: '',
  q: '',
  vocations: [],
  minLevel: '',
  maxLevel: '',
  minBid: '',
  maxBid: '',
  minAchievementPoints: '',
  maxAchievementPoints: '',
  minBossPoints: '',
  maxBossPoints: '',
  minCharmPoints: '',
  maxCharmPoints: '',
  minAnimusMasteries: '',
  maxAnimusMasteries: '',
  skillKeys: [],
  minSkill: '',
  maxSkill: '',
  battleyeTypes: [],
  transferTypes: [],
  achievementIds: [],
  bestiarySlugs: [],
  bosstiarySlugs: [],
  questKeys: [],
  characterItemKeys: [],
  outfitKeys: [],
  storeOutfitKeys: [],
  mountIds: [],
  storeMountIds: [],
  minRareOutfits: '',
  outfitRarities: [],
  outfitGenders: [],
  minRareMounts: '',
  mountRarities: [],
  minRareAchievements: '',
  achievementRarities: [],
}

function getSearchParam(
  sp: Record<string, string | string[] | undefined>,
  key: string,
): string {
  const v = sp[key]
  if (Array.isArray(v)) return v[0] ?? ''
  return typeof v === 'string' ? v : ''
}

function getSearchParamPref(
  sp: Record<string, string | string[] | undefined>,
  primary: string,
  legacy: string,
): string {
  const a = getSearchParam(sp, primary).trim()
  if (a) return a
  return getSearchParam(sp, legacy)
}

const MAX_BAZAAR_PAGE = 1_000_000

function parseBazaarBattleyeTypesFromSearchParams(
  sp: Record<string, string | string[] | undefined>,
): BazaarBattleyeType[] {
  const typesRaw = getSearchParamPref(sp, 'battleye_type', 'battleyeType')
  if (typesRaw.trim()) {
    const out: BazaarBattleyeType[] = []
    for (const part of typesRaw.split(',')) {
      const t = part.trim().toLowerCase()
      if (t === 'release' || t === 'dated') {
        if (!out.includes(t)) out.push(t)
      }
    }
    return out
  }
  const primary = getSearchParamPref(sp, 'battleye_release', 'battleyeRelease')
  const raw = (primary.trim() ? primary : getSearchParam(sp, 'battleye_protected'))
    .trim()
    .toLowerCase()
  if (raw === '1' || raw === 'true') return ['release']
  if (raw === '0' || raw === 'false') return ['dated']
  return []
}

function parseBazaarOutfitGenderListFromSearchParams(
  sp: Record<string, string | string[] | undefined>,
): BazaarOutfitGenderFilter[] {
  const raw = getSearchParamPref(sp, 'outfit_gender', 'outfitGender')
  if (!raw.trim()) return []
  const out: BazaarOutfitGenderFilter[] = []
  for (const part of raw.split(',')) {
    const t = part.trim().toLowerCase()
    if (t === 'female' || t === 'male') {
      if (!out.includes(t)) out.push(t)
    }
  }
  return out
}

function appendCommaList(p: URLSearchParams, key: string, values: readonly string[]) {
  if (values.length === 0) return
  p.set(key, values.join(','))
}

function parseBazaarTransferTypesFromSearchParams(
  sp: Record<string, string | string[] | undefined>,
): BazaarTransferTypeFilter[] {
  const raw = getSearchParamPref(sp, 'transfer_type', 'transferType')
  const set = new Set<BazaarTransferTypeFilter>()
  if (raw.trim()) {
    for (const part of raw.split(',')) {
      const n = normalizeTransferTypeFilterToken(part)
      if (n) set.add(n)
    }
  }
  if (getSearchParam(sp, 'transfer') === '1') {
    set.add('regular')
  }
  return BAZAAR_TRANSFER_TYPE_FILTERS.filter((t) => set.has(t))
}

function parseBazaarSkillKeysFromSearchParams(
  sp: Record<string, string | string[] | undefined>,
): BazaarSkillFilterKey[] {
  const multi = getSearchParamPref(sp, 'skill_keys', 'skillKeys')
  if (multi.trim()) return parseBazaarSkillFilterKeyList(multi)
  return parseBazaarSkillFilterKeyList(getSearchParamPref(sp, 'skill_key', 'skill'))
}

function parseBazaarPageFromSearchParams(
  sp: Record<string, string | string[] | undefined>,
): number {
  const raw = getSearchParam(sp, 'page').trim()
  if (!raw) return 1
  const n = Number.parseInt(raw, 10)
  if (!Number.isFinite(n) || n < 1) return 1
  return Math.min(Math.floor(n), MAX_BAZAAR_PAGE)
}

function sortedStringArrayEqual(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false
  const sa = [...a].sort((x, y) => x.localeCompare(y))
  const sb = [...b].sort((x, y) => x.localeCompare(y))
  return sa.every((v, i) => v === sb[i])
}

/** Drop unknown achievement id tokens from bazaar filter state. */
export function normalizeBazaarListFilters(
  catalog: PublicWikiCatalog | null,
  filters: BazaarListFilters,
): BazaarListFilters {
  const achievementIds = filterValidAchievementIds(catalog, filters.achievementIds)
  if (sortedStringArrayEqual(achievementIds, filters.achievementIds)) return filters
  return { ...filters, achievementIds }
}

export function bazaarStateFromSearchParams(
  sp: Record<string, string | string[] | undefined>,
  wikiCatalog: PublicWikiCatalog | null = null,
): { filters: BazaarListFilters; view: BazaarViewTab; page: number } {
  const sortRaw = getSearchParam(sp, 'sort').trim()
  const sortNormalized = sortRaw
    ? (BAZAAR_AUCTION_SORT_LEGACY[sortRaw] ?? sortRaw)
    : defaultBazaarListFilters.sort
  const sortFinal =
    sortNormalized && sortSet.has(sortNormalized)
      ? sortNormalized
      : defaultBazaarListFilters.sort
  const filters: BazaarListFilters = {
    sort: sortFinal,
    world: getSearchParam(sp, 'world'),
    q: getSearchParamPref(sp, 'character_name', 'q'),
    vocations: parseBazaarVocationSlugList(getSearchParam(sp, 'vocation')),
    minLevel: getSearchParamPref(sp, 'min_level', 'minLevel'),
    maxLevel: getSearchParamPref(sp, 'max_level', 'maxLevel'),
    minBid: getSearchParamPref(sp, 'min_bid_value', 'minBid'),
    maxBid: getSearchParamPref(sp, 'max_bid_value', 'maxBid'),
    minAchievementPoints: getSearchParamPref(
      sp,
      'min_achievement_points',
      'minAchievementPoints',
    ),
    maxAchievementPoints: getSearchParamPref(
      sp,
      'max_achievement_points',
      'maxAchievementPoints',
    ),
    minBossPoints: getSearchParamPref(sp, 'min_boss_points', 'minBossPoints'),
    maxBossPoints: getSearchParamPref(sp, 'max_boss_points', 'maxBossPoints'),
    minCharmPoints: getSearchParamPref(
      sp,
      'min_charm_points_total',
      'minCharmPoints',
    ),
    maxCharmPoints: getSearchParamPref(
      sp,
      'max_charm_points_total',
      'maxCharmPoints',
    ),
    minAnimusMasteries: getSearchParamPref(
      sp,
      'min_animus_masteries',
      'minAnimusMasteries',
    ),
    maxAnimusMasteries: getSearchParamPref(
      sp,
      'max_animus_masteries',
      'maxAnimusMasteries',
    ),
    skillKeys: parseBazaarSkillKeysFromSearchParams(sp),
    minSkill: getSearchParamPref(sp, 'min_skill_value', 'minSkill'),
    maxSkill: getSearchParamPref(sp, 'max_skill_value', 'maxSkill'),
    battleyeTypes: parseBazaarBattleyeTypesFromSearchParams(sp),
    transferTypes: parseBazaarTransferTypesFromSearchParams(sp),
    achievementIds: parseBazaarSlugListParam(getSearchParam(sp, 'achievement_ids')),
    bestiarySlugs: parseBazaarSlugListParam(
      getSearchParamPref(sp, 'bestiary_slugs', 'bestiary'),
    ),
    bosstiarySlugs: parseBazaarSlugListParam(
      getSearchParamPref(sp, 'bosstiary_slugs', 'bosstiary'),
    ),
    questKeys: parseBazaarKeyFilterList(
      getSearchParamPref(sp, 'quest_keys', 'quests'),
      { decodeUri: true },
    ),
    characterItemKeys: parseBazaarKeyFilterList(
      getSearchParamPref(sp, 'character_item_keys', 'featured_item_keys') ||
        getSearchParam(sp, 'featuredItems'),
      { decodeUri: true },
    ),
    outfitKeys: parseBazaarKeyFilterList(
      getSearchParamPref(sp, 'outfit_keys', 'outfits'),
      { decodeUri: true },
    ),
    storeOutfitKeys: parseBazaarKeyFilterList(
      getSearchParamPref(sp, 'store_outfit_keys', 'storeOutfits'),
      { decodeUri: true },
    ),
    mountIds: parseBazaarSlugListParam(
      getSearchParamPref(sp, 'mount_ids', 'mounts'),
    ),
    storeMountIds: parseBazaarSlugListParam(
      getSearchParamPref(sp, 'store_mount_ids', 'storeMounts'),
    ),
    minRareOutfits: getSearchParamPref(sp, 'min_rare_outfits', 'minRareOutfits'),
    outfitRarities: parseBazaarCatalogRarityBandList(
      getSearchParamPref(sp, 'outfit_rarity', 'outfitRarity'),
    ),
    outfitGenders: parseBazaarOutfitGenderListFromSearchParams(sp),
    minRareMounts: getSearchParamPref(sp, 'min_rare_mounts', 'minRareMounts'),
    mountRarities: parseBazaarCatalogRarityBandList(
      getSearchParamPref(sp, 'mount_rarity', 'mountRarity'),
    ),
    minRareAchievements: getSearchParamPref(
      sp,
      'min_rare_achievements',
      'minRareAchievements',
    ),
    achievementRarities: parseBazaarCatalogRarityBandList(
      getSearchParamPref(sp, 'achievement_rarity', 'achievementRarity'),
    ),
  }
  const view: BazaarViewTab = getSearchParam(sp, 'view') === 'historical' ? 'historical' : 'current'
  const page = parseBazaarPageFromSearchParams(sp)
  return {
    filters: normalizeBazaarListFilters(
      wikiCatalog,
      applyDefaultRareBandsForMinCounts(filters),
    ),
    view,
    page,
  }
}

function appendBattleyeTypes(p: URLSearchParams, types: readonly BazaarBattleyeType[]) {
  if (types.length === 1 && types[0] === 'release') p.set('battleye_release', '1')
  else if (types.length === 1 && types[0] === 'dated') p.set('battleye_release', '0')
  else if (types.length > 0 && types.length < 2) appendCommaList(p, 'battleye_type', types)
}

function appendBazaarListFiltersToParams(p: URLSearchParams, f: BazaarListFilters) {
  if (f.world.trim()) p.set('world', f.world.trim())
  if (f.q.trim()) p.set('character_name', f.q.trim())
  appendCommaList(p, 'vocation', f.vocations)
  appendNumeric(p, 'min_level', f.minLevel)
  appendNumeric(p, 'max_level', f.maxLevel)
  appendNumeric(p, 'min_bid_value', f.minBid)
  appendNumeric(p, 'max_bid_value', f.maxBid)
  appendNumeric(p, 'min_achievement_points', f.minAchievementPoints)
  appendNumeric(p, 'max_achievement_points', f.maxAchievementPoints)
  appendNumeric(p, 'min_boss_points', f.minBossPoints)
  appendNumeric(p, 'max_boss_points', f.maxBossPoints)
  appendNumeric(p, 'min_charm_points_total', f.minCharmPoints)
  appendNumeric(p, 'max_charm_points_total', f.maxCharmPoints)
  appendNumeric(p, 'min_animus_masteries', f.minAnimusMasteries)
  appendNumeric(p, 'max_animus_masteries', f.maxAnimusMasteries)
  if (f.skillKeys.length === 1) p.set('skill_key', f.skillKeys[0])
  else if (f.skillKeys.length > 1) appendCommaList(p, 'skill_keys', f.skillKeys)
  appendNumeric(p, 'min_skill_value', f.minSkill)
  appendNumeric(p, 'max_skill_value', f.maxSkill)
  appendBattleyeTypes(p, f.battleyeTypes)
  if (f.transferTypes.length > 0) p.set('transfer_type', f.transferTypes.join(','))
  appendSlugList(p, 'achievement_ids', f.achievementIds)
  appendSlugList(p, 'bestiary_slugs', f.bestiarySlugs)
  appendSlugList(p, 'bosstiary_slugs', f.bosstiarySlugs)
  appendKeyList(p, 'quest_keys', f.questKeys)
  appendKeyList(p, 'character_item_keys', f.characterItemKeys)
  appendKeyList(p, 'outfit_keys', f.outfitKeys)
  appendKeyList(p, 'store_outfit_keys', f.storeOutfitKeys)
  appendSlugList(p, 'mount_ids', f.mountIds)
  appendSlugList(p, 'store_mount_ids', f.storeMountIds)
  if (f.outfitRarities.length > 0) {
    appendCommaList(p, 'outfit_rarity', f.outfitRarities)
  }
  appendNumeric(p, 'min_rare_outfits', f.minRareOutfits)
  if (f.outfitGenders.length === 1) p.set('outfit_gender', f.outfitGenders[0])
  if (f.mountRarities.length > 0) {
    appendCommaList(p, 'mount_rarity', f.mountRarities)
  }
  appendNumeric(p, 'min_rare_mounts', f.minRareMounts)
  if (f.achievementRarities.length > 0) {
    appendCommaList(p, 'achievement_rarity', f.achievementRarities)
  }
  appendNumeric(p, 'min_rare_achievements', f.minRareAchievements)
}

function appendNumeric(p: URLSearchParams, key: string, raw: string) {
  const t = raw.trim()
  if (t) p.set(key, t)
}

function appendSlugList(p: URLSearchParams, key: string, slugs: readonly string[]) {
  const s = serializeBazaarSlugList(slugs)
  if (s) p.set(key, s)
}

function appendKeyList(p: URLSearchParams, key: string, keys: readonly string[]) {
  if (keys.length === 0) return
  p.set(key, keys.join(','))
}

export function toBazaarAuctionsApiQuery(
  scope: 'current' | 'historical' | 'all',
  f: BazaarListFilters,
  page: number = 1,
  pageSize: number = BAZAAR_LIST_PAGE_SIZE,
): string {
  const p = new URLSearchParams()
  p.set('scope', scope)
  const safePage =
    Number.isFinite(page) && page >= 1 ? Math.min(Math.floor(page), MAX_BAZAAR_PAGE) : 1
  const limit = Number.isFinite(pageSize) && pageSize >= 1 ? Math.min(Math.floor(pageSize), BAZAAR_LIST_PAGE_SIZE) : BAZAAR_LIST_PAGE_SIZE
  const offset = (safePage - 1) * limit
  p.set('limit', String(limit))
  p.set('offset', String(offset))
  p.set('sort', f.sort || defaultBazaarListFilters.sort)
  appendBazaarListFiltersToParams(p, f)
  return p.toString()
}

/** Full bazaar UI state for the page URL (sort always; `view` when historical; `page` when page is greater than 1). */
export function filtersToPathQuery(
  f: BazaarListFilters,
  view: BazaarViewTab = 'current',
  page: number = 1,
): string {
  const p = new URLSearchParams()
  p.set('sort', f.sort || defaultBazaarListFilters.sort)
  if (view === 'historical') p.set('view', 'historical')
  appendBazaarListFiltersToParams(p, f)
  const safePage =
    Number.isFinite(page) && page > 1
      ? Math.min(Math.floor(page), MAX_BAZAAR_PAGE)
      : 1
  if (safePage > 1) p.set('page', String(safePage))
  const qs = p.toString()
  return qs ? `?${qs}` : '?'
}
