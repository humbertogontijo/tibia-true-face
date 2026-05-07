/** Query params for `/bazaar/auctions` (shared by SSR page and client refetch). */

import {
  BAZAAR_AUCTION_SORT_LEGACY,
  BAZAAR_AUCTION_SORT_VALUES,
  BAZAAR_SLUG_FILTER_LIMIT,
  parseBazaarKeyFilterList,
  parseBazaarSlugFilterList,
  parseBazaarCatalogRarityBand,
  serializeBazaarSlugList as serializeBazaarSlugListShared,
  type BazaarAuctionSortValue,
  type BazaarVocationSlug,
  BAZAAR_VOCATION_SLUGS,
  isBazaarSkillFilterKey,
} from '@tibia-true-face/shared'
import {
  BAZAAR_TRANSFER_TYPE_FILTERS,
  normalizeTransferTypeFilterToken,
  type BazaarTransferTypeFilter,
} from '@tibia-true-face/tibia-data'

export type { BazaarAuctionSortValue, BazaarVocationSlug }

export { BAZAAR_AUCTION_SORT_LEGACY, BAZAAR_AUCTION_SORT_VALUES, BAZAAR_SLUG_FILTER_LIMIT }

/** Matches bazaar grid page size; API uses the same for `limit` + `offset` pagination. */
export const BAZAAR_LIST_PAGE_SIZE = 20

const vocationSlugSet = new Set<string>(BAZAAR_VOCATION_SLUGS)

function sanitizeVocationParam(raw: string): string {
  const t = raw.trim()
  if (!t) return ''
  return vocationSlugSet.has(t) ? t : ''
}

function sanitizeSkillKeyParam(raw: string): string {
  const t = raw.trim()
  if (!t) return ''
  return isBazaarSkillFilterKey(t) ? t : ''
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

/** Tibia Data `battleye_date`: `release` (green) vs dated worlds (yellow). */
export type BazaarBattleyeFilter = 'any' | 'release' | 'dated'

/** Gender for bazaar UI: filters `/bazaar/auctions` by `auction.sex` when `male`/`female`; `any` lists both. Rarity ring tint uses male Mage/Summoner mapping when `any`. */
export type BazaarOutfitGender = 'male' | 'female' | 'any'

export type BazaarListFilters = {
  sort: string
  world: string
  q: string
  vocation: string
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
  /** Skill column from `characters.skills` JSON (empty = do not filter by skill value). */
  skillKey: string
  /** Min skill value for {@link skillKey}. */
  minSkill: string
  /** Max skill value for {@link skillKey}. */
  maxSkill: string
  battleyeFilter: BazaarBattleyeFilter
  /**
   * Tibia Data `transfer_type` values to include (OR). Empty = no filter.
   * `regular` = world transfer available.
   */
  transferTypes: BazaarTransferTypeFilter[]
  /** Must have every listed achievement slug (AND). */
  achievementSlugs: string[]
  /** Must have every listed bestiary creature slug. */
  bestiarySlugs: string[]
  /** Must have every listed bosstiary boss slug. */
  bosstiarySlugs: string[]
  /** Must have every listed quest line (exact key, AND). */
  questKeys: string[]
  /** Must have every listed featured item key (AND). */
  featuredItemKeys: string[]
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
  /** Rarity band for {@link minRareOutfits} (`mythic` / `rare` / `uncommon`). */
  outfitRarity: string
  /** Filters by character sex when male/female; `any` omits that filter and matches male ring tint for trade-outfit rarity (female swaps Mage/Summoner). */
  outfitGender: BazaarOutfitGender
  minRareMounts: string
  mountRarity: string
  minRareAchievements: string
  achievementRarity: string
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

export const defaultBazaarListFilters: BazaarListFilters = {
  sort: 'auction_end_asc',
  world: '',
  q: '',
  vocation: '',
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
  skillKey: '',
  minSkill: '',
  maxSkill: '',
  battleyeFilter: 'any',
  transferTypes: [],
  achievementSlugs: [],
  bestiarySlugs: [],
  bosstiarySlugs: [],
  questKeys: [],
  featuredItemKeys: [],
  outfitKeys: [],
  storeOutfitKeys: [],
  mountIds: [],
  storeMountIds: [],
  minRareOutfits: '',
  outfitRarity: '',
  outfitGender: 'any',
  minRareMounts: '',
  mountRarity: '',
  minRareAchievements: '',
  achievementRarity: '',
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

function parseBazaarBattleyeFilterFromSearchParams(
  sp: Record<string, string | string[] | undefined>,
): BazaarBattleyeFilter {
  const primary = getSearchParamPref(sp, 'battleye_release', 'battleyeRelease')
  const raw = (primary.trim() ? primary : getSearchParam(sp, 'battleye_protected')).trim().toLowerCase()
  if (raw === '1' || raw === 'true') return 'release'
  if (raw === '0' || raw === 'false') return 'dated'
  return 'any'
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

function sanitizeBazaarCatalogRarityBandParam(raw: string): string {
  const p = parseBazaarCatalogRarityBand(raw.trim())
  return p ?? ''
}

function parseBazaarOutfitGenderParam(raw: string): BazaarOutfitGender {
  const t = raw.trim().toLowerCase()
  if (t === 'female') return 'female'
  if (t === 'male') return 'male'
  return 'any'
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

export function bazaarStateFromSearchParams(
  sp: Record<string, string | string[] | undefined>,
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
    vocation: sanitizeVocationParam(getSearchParam(sp, 'vocation')),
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
    skillKey: sanitizeSkillKeyParam(
      getSearchParamPref(sp, 'skill_key', 'skill'),
    ),
    minSkill: getSearchParamPref(sp, 'min_skill_value', 'minSkill'),
    maxSkill: getSearchParamPref(sp, 'max_skill_value', 'maxSkill'),
    battleyeFilter: parseBazaarBattleyeFilterFromSearchParams(sp),
    transferTypes: parseBazaarTransferTypesFromSearchParams(sp),
    achievementSlugs: parseBazaarSlugListParam(
      getSearchParamPref(sp, 'achievement_slugs', 'achievements'),
    ),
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
    featuredItemKeys: parseBazaarKeyFilterList(
      getSearchParamPref(sp, 'featured_item_keys', 'featuredItems'),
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
    outfitRarity: sanitizeBazaarCatalogRarityBandParam(
      getSearchParamPref(sp, 'outfit_rarity', 'outfitRarity'),
    ),
    outfitGender: parseBazaarOutfitGenderParam(
      getSearchParamPref(sp, 'outfit_gender', 'outfitGender'),
    ),
    minRareMounts: getSearchParamPref(sp, 'min_rare_mounts', 'minRareMounts'),
    mountRarity: sanitizeBazaarCatalogRarityBandParam(
      getSearchParamPref(sp, 'mount_rarity', 'mountRarity'),
    ),
    minRareAchievements: getSearchParamPref(
      sp,
      'min_rare_achievements',
      'minRareAchievements',
    ),
    achievementRarity: sanitizeBazaarCatalogRarityBandParam(
      getSearchParamPref(sp, 'achievement_rarity', 'achievementRarity'),
    ),
  }
  const view: BazaarViewTab = getSearchParam(sp, 'view') === 'historical' ? 'historical' : 'current'
  const page = parseBazaarPageFromSearchParams(sp)
  return { filters, view, page }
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
): string {
  const p = new URLSearchParams()
  p.set('scope', scope)
  const safePage =
    Number.isFinite(page) && page >= 1 ? Math.min(Math.floor(page), MAX_BAZAAR_PAGE) : 1
  const offset = (safePage - 1) * BAZAAR_LIST_PAGE_SIZE
  p.set('limit', String(BAZAAR_LIST_PAGE_SIZE))
  p.set('offset', String(offset))
  p.set('sort', f.sort || defaultBazaarListFilters.sort)
  if (f.world.trim()) p.set('world', f.world.trim())
  if (f.q.trim()) p.set('character_name', f.q.trim())
  if (f.vocation.trim()) p.set('vocation', f.vocation.trim())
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
  if (f.skillKey.trim()) p.set('skill_key', f.skillKey.trim())
  appendNumeric(p, 'min_skill_value', f.minSkill)
  appendNumeric(p, 'max_skill_value', f.maxSkill)
  if (f.battleyeFilter === 'release') p.set('battleye_release', '1')
  if (f.battleyeFilter === 'dated') p.set('battleye_release', '0')
  if (f.transferTypes.length > 0) p.set('transfer_type', f.transferTypes.join(','))
  appendSlugList(p, 'achievement_slugs', f.achievementSlugs)
  appendSlugList(p, 'bestiary_slugs', f.bestiarySlugs)
  appendSlugList(p, 'bosstiary_slugs', f.bosstiarySlugs)
  appendKeyList(p, 'quest_keys', f.questKeys)
  appendKeyList(p, 'featured_item_keys', f.featuredItemKeys)
  appendKeyList(p, 'outfit_keys', f.outfitKeys)
  appendKeyList(p, 'store_outfit_keys', f.storeOutfitKeys)
  appendSlugList(p, 'mount_ids', f.mountIds)
  appendSlugList(p, 'store_mount_ids', f.storeMountIds)
  if (f.outfitRarity.trim()) {
    p.set('outfit_rarity', f.outfitRarity.trim())
    appendNumeric(p, 'min_rare_outfits', f.minRareOutfits)
  }
  if (f.outfitGender === 'male' || f.outfitGender === 'female') {
    p.set('outfit_gender', f.outfitGender)
  }
  if (f.mountRarity.trim()) {
    p.set('mount_rarity', f.mountRarity.trim())
    appendNumeric(p, 'min_rare_mounts', f.minRareMounts)
  }
  if (f.achievementRarity.trim()) {
    p.set('achievement_rarity', f.achievementRarity.trim())
    appendNumeric(p, 'min_rare_achievements', f.minRareAchievements)
  }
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
  if (f.world.trim()) p.set('world', f.world.trim())
  if (f.q.trim()) p.set('character_name', f.q.trim())
  if (f.vocation.trim()) p.set('vocation', f.vocation.trim())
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
  if (f.skillKey.trim()) p.set('skill_key', f.skillKey.trim())
  appendNumeric(p, 'min_skill_value', f.minSkill)
  appendNumeric(p, 'max_skill_value', f.maxSkill)
  if (f.battleyeFilter === 'release') p.set('battleye_release', '1')
  if (f.battleyeFilter === 'dated') p.set('battleye_release', '0')
  if (f.transferTypes.length > 0) p.set('transfer_type', f.transferTypes.join(','))
  appendSlugList(p, 'achievement_slugs', f.achievementSlugs)
  appendSlugList(p, 'bestiary_slugs', f.bestiarySlugs)
  appendSlugList(p, 'bosstiary_slugs', f.bosstiarySlugs)
  appendKeyList(p, 'quest_keys', f.questKeys)
  appendKeyList(p, 'featured_item_keys', f.featuredItemKeys)
  appendKeyList(p, 'outfit_keys', f.outfitKeys)
  appendKeyList(p, 'store_outfit_keys', f.storeOutfitKeys)
  appendSlugList(p, 'mount_ids', f.mountIds)
  appendSlugList(p, 'store_mount_ids', f.storeMountIds)
  if (f.outfitRarity.trim()) {
    p.set('outfit_rarity', f.outfitRarity.trim())
    appendNumeric(p, 'min_rare_outfits', f.minRareOutfits)
  }
  if (f.outfitGender === 'male' || f.outfitGender === 'female') {
    p.set('outfit_gender', f.outfitGender)
  }
  if (f.mountRarity.trim()) {
    p.set('mount_rarity', f.mountRarity.trim())
    appendNumeric(p, 'min_rare_mounts', f.minRareMounts)
  }
  if (f.achievementRarity.trim()) {
    p.set('achievement_rarity', f.achievementRarity.trim())
    appendNumeric(p, 'min_rare_achievements', f.minRareAchievements)
  }
  const safePage =
    Number.isFinite(page) && page > 1
      ? Math.min(Math.floor(page), MAX_BAZAAR_PAGE)
      : 1
  if (safePage > 1) p.set('page', String(safePage))
  const qs = p.toString()
  return qs ? `?${qs}` : '?'
}
