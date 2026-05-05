import type {
  BazaarOutfitEntry,
  BazaarStoreItemRow,
  BestiaryProgress,
  BosstiaryProgress,
  CharacterOutfit,
  CharacterRarityPopulationPcts,
  PublicCharacter,
  PublicPointStatSnapshot,
  AchievementCategory,
} from '@tibia-true-face/shared'

export type {
  AchievementCategory,
  BazaarOutfitEntry,
  BazaarStoreItemRow,
  BestiaryProgress,
  BosstiaryProgress,
  CharacterOutfit,
  CharacterRarityPopulationPcts,
  PublicCharacter,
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
  /** Tibia Data `battleye_date` for the character's world (`"release"` = green icon). */
  battleyeDate?: string | null
  transferType?: string | null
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
  /** From point statistics worker (GET /bazaar/auctions) when a `characters` row exists. */
  pointStatSnapshot?: PublicPointStatSnapshot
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
  /** Heuristic bucket from TibiaWiki text (same rules as catalog `inferAchievementCategory`). */
  category: AchievementCategory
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
