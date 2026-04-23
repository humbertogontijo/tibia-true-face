/** Query params for `/bazaar/auctions` (shared by SSR page and client refetch). */

import {
  BAZAAR_AUCTION_SORT_VALUES,
  BAZAAR_SLUG_FILTER_LIMIT,
  parseBazaarKeyFilterList,
  parseBazaarSlugFilterList,
  serializeBazaarSlugList as serializeBazaarSlugListShared,
  type BazaarAuctionSortValue,
  type BazaarVocationSlug,
  BAZAAR_VOCATION_SLUGS,
  isBazaarSkillFilterKey,
} from '@tibiagram/shared'

export type { BazaarAuctionSortValue, BazaarVocationSlug }

export { BAZAAR_AUCTION_SORT_VALUES, BAZAAR_SLUG_FILTER_LIMIT }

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
  /** Require transfer available. */
  transferOnly: boolean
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
}

/** Sort field in the UI (paired with {@link BazaarSortDir} except `scraped`, which is always newest-first). */
export type BazaarSortField =
  | 'auction_end'
  | 'level'
  | 'bid'
  | 'name'
  | 'scraped'
  | 'achievement_points'
  | 'boss_points'
  | 'charm_points'

export type BazaarSortDir = 'asc' | 'desc'

export const bazaarSortFieldOptions: { value: BazaarSortField; label: string }[] = [
  { value: 'auction_end', label: 'Auction end' },
  { value: 'level', label: 'Level' },
  { value: 'bid', label: 'Current bid' },
  { value: 'achievement_points', label: 'Achievement points' },
  { value: 'boss_points', label: 'Boss points' },
  { value: 'charm_points', label: 'Charm points' },
  { value: 'name', label: 'Name' },
  { value: 'scraped', label: 'Scraped at' },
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
    case 'bid':
      return [
        { value: 'asc', label: 'Low → high' },
        { value: 'desc', label: 'High → low' },
      ]
    case 'achievement_points':
    case 'boss_points':
    case 'charm_points':
      return [
        { value: 'desc', label: 'High → low' },
        { value: 'asc', label: 'Low → high' },
      ]
    case 'name':
      return [
        { value: 'asc', label: 'A → Z' },
        { value: 'desc', label: 'Z → A' },
      ]
    case 'scraped':
      return [{ value: 'desc', label: 'Newest first' }]
  }
}

export function parseBazaarSort(sort: string): { field: BazaarSortField; order: BazaarSortDir } {
  if (sort === 'scraped_desc') return { field: 'scraped', order: 'desc' }
  const m = sort.match(
    /^(auction_end|level|bid|name|achievement_points|boss_points|charm_points)_(asc|desc)$/,
  )
  if (m) {
    return { field: m[1] as BazaarSortField, order: m[2] as BazaarSortDir }
  }
  return { field: 'auction_end', order: 'asc' }
}

export function composeBazaarSort(field: BazaarSortField, order: BazaarSortDir): string {
  if (field === 'scraped') return 'scraped_desc'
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
  transferOnly: false,
  achievementSlugs: [],
  bestiarySlugs: [],
  bosstiarySlugs: [],
  questKeys: [],
  featuredItemKeys: [],
  outfitKeys: [],
  storeOutfitKeys: [],
  mountIds: [],
  storeMountIds: [],
}

function getSearchParam(
  sp: Record<string, string | string[] | undefined>,
  key: string,
): string {
  const v = sp[key]
  if (Array.isArray(v)) return v[0] ?? ''
  return typeof v === 'string' ? v : ''
}

const MAX_BAZAAR_PAGE = 1_000_000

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
  const sortRaw = getSearchParam(sp, 'sort')
  const filters: BazaarListFilters = {
    sort:
      sortRaw && sortSet.has(sortRaw) ? sortRaw : defaultBazaarListFilters.sort,
    world: getSearchParam(sp, 'world'),
    q: getSearchParam(sp, 'q'),
    vocation: sanitizeVocationParam(getSearchParam(sp, 'vocation')),
    minLevel: getSearchParam(sp, 'minLevel'),
    maxLevel: getSearchParam(sp, 'maxLevel'),
    minBid: getSearchParam(sp, 'minBid'),
    maxBid: getSearchParam(sp, 'maxBid'),
    minAchievementPoints: getSearchParam(sp, 'minAchievementPoints'),
    maxAchievementPoints: getSearchParam(sp, 'maxAchievementPoints'),
    minBossPoints: getSearchParam(sp, 'minBossPoints'),
    maxBossPoints: getSearchParam(sp, 'maxBossPoints'),
    minCharmPoints: getSearchParam(sp, 'minCharmPoints'),
    maxCharmPoints: getSearchParam(sp, 'maxCharmPoints'),
    minAnimusMasteries: getSearchParam(sp, 'minAnimusMasteries'),
    maxAnimusMasteries: getSearchParam(sp, 'maxAnimusMasteries'),
    skillKey: sanitizeSkillKeyParam(getSearchParam(sp, 'skill')),
    minSkill: getSearchParam(sp, 'minSkill'),
    maxSkill: getSearchParam(sp, 'maxSkill'),
    transferOnly: getSearchParam(sp, 'transfer') === '1',
    achievementSlugs: parseBazaarSlugListParam(getSearchParam(sp, 'achievements')),
    bestiarySlugs: parseBazaarSlugListParam(getSearchParam(sp, 'bestiary')),
    bosstiarySlugs: parseBazaarSlugListParam(getSearchParam(sp, 'bosstiary')),
    questKeys: parseBazaarKeyFilterList(getSearchParam(sp, 'quests'), { decodeUri: true }),
    featuredItemKeys: parseBazaarKeyFilterList(getSearchParam(sp, 'featuredItems'), {
      decodeUri: true,
    }),
    outfitKeys: parseBazaarKeyFilterList(getSearchParam(sp, 'outfits'), { decodeUri: true }),
    storeOutfitKeys: parseBazaarKeyFilterList(getSearchParam(sp, 'storeOutfits'), {
      decodeUri: true,
    }),
    mountIds: parseBazaarSlugListParam(getSearchParam(sp, 'mounts')),
    storeMountIds: parseBazaarSlugListParam(getSearchParam(sp, 'storeMounts')),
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
  if (f.q.trim()) p.set('q', f.q.trim())
  if (f.vocation.trim()) p.set('vocation', f.vocation.trim())
  appendNumeric(p, 'minLevel', f.minLevel)
  appendNumeric(p, 'maxLevel', f.maxLevel)
  appendNumeric(p, 'minBid', f.minBid)
  appendNumeric(p, 'maxBid', f.maxBid)
  appendNumeric(p, 'minAchievementPoints', f.minAchievementPoints)
  appendNumeric(p, 'maxAchievementPoints', f.maxAchievementPoints)
  appendNumeric(p, 'minBossPoints', f.minBossPoints)
  appendNumeric(p, 'maxBossPoints', f.maxBossPoints)
  appendNumeric(p, 'minCharmPoints', f.minCharmPoints)
  appendNumeric(p, 'maxCharmPoints', f.maxCharmPoints)
  appendNumeric(p, 'minAnimusMasteries', f.minAnimusMasteries)
  appendNumeric(p, 'maxAnimusMasteries', f.maxAnimusMasteries)
  if (f.skillKey.trim()) p.set('skill', f.skillKey.trim())
  appendNumeric(p, 'minSkill', f.minSkill)
  appendNumeric(p, 'maxSkill', f.maxSkill)
  if (f.transferOnly) p.set('transfer', '1')
  appendSlugList(p, 'achievements', f.achievementSlugs)
  appendSlugList(p, 'bestiary', f.bestiarySlugs)
  appendSlugList(p, 'bosstiary', f.bosstiarySlugs)
  appendKeyList(p, 'quests', f.questKeys)
  appendKeyList(p, 'featuredItems', f.featuredItemKeys)
  appendKeyList(p, 'outfits', f.outfitKeys)
  appendKeyList(p, 'storeOutfits', f.storeOutfitKeys)
  appendSlugList(p, 'mounts', f.mountIds)
  appendSlugList(p, 'storeMounts', f.storeMountIds)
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
  if (f.q.trim()) p.set('q', f.q.trim())
  if (f.vocation.trim()) p.set('vocation', f.vocation.trim())
  appendNumeric(p, 'minLevel', f.minLevel)
  appendNumeric(p, 'maxLevel', f.maxLevel)
  appendNumeric(p, 'minBid', f.minBid)
  appendNumeric(p, 'maxBid', f.maxBid)
  appendNumeric(p, 'minAchievementPoints', f.minAchievementPoints)
  appendNumeric(p, 'maxAchievementPoints', f.maxAchievementPoints)
  appendNumeric(p, 'minBossPoints', f.minBossPoints)
  appendNumeric(p, 'maxBossPoints', f.maxBossPoints)
  appendNumeric(p, 'minCharmPoints', f.minCharmPoints)
  appendNumeric(p, 'maxCharmPoints', f.maxCharmPoints)
  appendNumeric(p, 'minAnimusMasteries', f.minAnimusMasteries)
  appendNumeric(p, 'maxAnimusMasteries', f.maxAnimusMasteries)
  if (f.skillKey.trim()) p.set('skill', f.skillKey.trim())
  appendNumeric(p, 'minSkill', f.minSkill)
  appendNumeric(p, 'maxSkill', f.maxSkill)
  if (f.transferOnly) p.set('transfer', '1')
  appendSlugList(p, 'achievements', f.achievementSlugs)
  appendSlugList(p, 'bestiary', f.bestiarySlugs)
  appendSlugList(p, 'bosstiary', f.bosstiarySlugs)
  appendKeyList(p, 'quests', f.questKeys)
  appendKeyList(p, 'featuredItems', f.featuredItemKeys)
  appendKeyList(p, 'outfits', f.outfitKeys)
  appendKeyList(p, 'storeOutfits', f.storeOutfitKeys)
  appendSlugList(p, 'mounts', f.mountIds)
  appendSlugList(p, 'storeMounts', f.storeMountIds)
  const safePage =
    Number.isFinite(page) && page > 1
      ? Math.min(Math.floor(page), MAX_BAZAAR_PAGE)
      : 1
  if (safePage > 1) p.set('page', String(safePage))
  const qs = p.toString()
  return qs ? `?${qs}` : '?'
}
