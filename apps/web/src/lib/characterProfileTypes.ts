import type {
  BazaarOutfitEntry,
  BazaarStoreItemRow,
  BestiaryProgress,
  BosstiaryProgress,
  CharacterOutfit,
} from '@tibiagram/shared'

export type {
  BazaarOutfitEntry,
  BazaarStoreItemRow,
  BestiaryProgress,
  BosstiaryProgress,
  CharacterOutfit,
}

/** Population % per slug, keyed by rarity-catalog metric (from GET /characters/:id). */
export type CharacterRarityPopulationPcts = {
  achievement?: Record<string, number>
  bestiary?: Record<string, number>
  bosstiary?: Record<string, number>
  item?: Record<string, number>
  quest?: Record<string, number>
  outfit_male?: Record<string, number>
  outfit_female?: Record<string, number>
  mount?: Record<string, number>
}

/**
 * Character fields returned by GET /bazaar/auctions only — omits large JSON columns
 * (bestiary, bosstiary, quests, achievements, store line items, etc.) so list payloads
 * stay small for RSC transfer. Catalog tallies are counts; featured auction items are up to
 * four item tokens (see {@link BazaarAuctionInsights}).
 */
export type BazaarAuctionListCharacter = {
  /** Snowflake id when a `characters` row exists for this name; otherwise null. */
  id: string | null
  name: string
  world: string | null
  level: number | null
  vocation: string | null
  sex: string | null
  skills: Record<string, number> | null
  achievementPoints: number | null
  bossPoints: number | null
  huntingTaskPoints: number | null
  outfit: CharacterOutfit | null
  profileAuctionEnd?: string | null
  transfer?: boolean | null
  charmExpansion?: boolean | null
  charmPointsTotal?: number | null
  hirelingCount?: number | null
  hirelingJobs?: number | null
  hirelingOutfits?: number | null
  huntingSlot?: boolean | null
  preySlot?: boolean | null
  animusMasteries?: number | null
  imbuements?: string[] | null
  gemLesser?: number | null
  gemRegular?: number | null
  gemGreater?: number | null
  featuredItems: string[]
  /**
   * Population % of characters holding each featured item (same order as {@link featuredItems}).
   * From `rarity_catalog` metric `item`; omitted when the list response did not load item stats.
   */
  featuredItemPopulationPcts?: (number | null)[]
  /** Quest line keys from the auction scrape (for rarity tinting). */
  questLines?: string[]
  /** Population % per quest line (same order as {@link questLines}). */
  questPopulationPcts?: (number | null)[]
  outfitCount: number
  storeOutfitCount: number
  mountCount: number
  storeMountCount: number
  storeLineCount: number
  provenance: number
  sourceUpdatedAt: string | null
  createdAt: string
  updatedAt: string
}

/** Public character row from GET /characters/:id or lookup */
export type PublicCharacter = {
  id: string
  name: string
  world: string | null
  level: number | null
  vocation: string | null
  sex: string | null
  skills: Record<string, number> | null
  achievementPoints: number | null
  bossPoints: number | null
  huntingTaskPoints: number | null
  outfit: CharacterOutfit | null
  bestiary: BestiaryProgress | null
  bosstiary: BosstiaryProgress | null
  /** Auction end of the listing that last filled the snapshot fields below (merge policy). */
  profileAuctionEnd?: string | null
  transfer?: boolean | null
  charmExpansion?: boolean | null
  charmPointsTotal?: number | null
  hirelingCount?: number | null
  hirelingJobs?: number | null
  hirelingOutfits?: number | null
  huntingSlot?: boolean | null
  preySlot?: boolean | null
  animusMasteries?: number | null
  imbuements?: string[] | null
  quests?: string[] | null
  items?: string[] | null
  gemLesser?: number | null
  gemRegular?: number | null
  gemGreater?: number | null
  greaterGems?: string[] | null
  storeItems?: BazaarStoreItemRow[] | null
  outfits?: BazaarOutfitEntry[] | null
  storeOutfits?: BazaarOutfitEntry[] | null
  mounts?: string[] | null
  storeMounts?: string[] | null
  /** Slug list from auction scrape / TibiaData migration (jsonb). */
  achievements?: string[] | null
  /** Slugs from verified owner (paste and/or picker). */
  inputAchievements?: string[] | null
  /** Owner-provided bestiary; merged with bazaar `bestiary` in API responses as `bestiary`. */
  inputBestiary?: BestiaryProgress | null
  /** Owner-provided bosstiary; merged with bazaar `bosstiary` in API responses as `bosstiary`. */
  inputBosstiary?: BosstiaryProgress | null
  /** Rarity snapshot for UI tinting (optional). */
  rarityPopulationPcts?: CharacterRarityPopulationPcts
  provenance: number
  sourceUpdatedAt: string | null
  createdAt: string
  updatedAt: string
}

export type CharacterAchievementRow = {
  slug: string
  displayName: string
  description: string | null
  /** How to obtain (TibiaWiki); may include `[[link]]` markup. */
  spoiler: string | null
  grade: number | null
  secret: boolean
  points: number | null
  source: 'auction' | 'paste'
}

/** API payload before client enrichment from TibiaWiki catalog. */
export type AchievementSlugSourceRow = {
  slug: string
  source: 'auction' | 'paste'
}

export type CharacterAchievementsResponse = {
  /** Merged slugs with source; distinct from {@link PublicCharacter.achievements} (raw slug array on the character row). */
  slugSources: AchievementSlugSourceRow[]
  pastedAchievements: AchievementSlugSourceRow[]
  auctionAchievements: AchievementSlugSourceRow[]
}
