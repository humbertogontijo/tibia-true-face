import type { AchievementCategory } from './achievementCategory'

/** TibiaWiki-derived catalog row shapes (split modules in `@tibia-true-face/tibia-wiki/generated/v1`). */

export type AchievementCatalogEntry = {
  slug: string
  name: string
  grade: number | null
  points: number | null
  secret: boolean
  /** TibiaWiki achievement description (flavor text). */
  description: string | null
  /** How to obtain; may contain wiki link markup `[[Page]]` / `[[Page|Label]]`. */
  spoiler: string | null
  /** Inferred from wiki text; heuristic only. */
  category: AchievementCategory
}

export type BestiaryCatalogEntry = {
  slug: string
  /** TibiaWiki creature `name` (title case). */
  name: string
  bestiaryClass: string | null
  bestiaryLevel: string | null
  creatureclass: string | null
  location: string | null
}

export type BosstiaryCatalogEntry = {
  slug: string
  name: string
  bosstiaryClass: string | null
  creatureclass: string | null
  location: string | null
}

export type OutfitCatalogEntry = {
  name: string
  male_id: string | null
  female_id: string | null
  primarytype: string | null
  premium: boolean | null
  achievement: string | null
  /** Wiki `bought` field: store purchase (`yes`) vs not (`no`); `null` when absent/unknown. */
  bought: boolean | null
}

export type MountCatalogEntry = {
  slug: string
  name: string
  mount_id: string | null
  speed: number | null
  achievement: string | null
  bought: boolean | null
}

/** TibiaWiki quest (`templateType` Quest). */
export type QuestCatalogEntry = {
  slug: string
  name: string
  premium: boolean | null
  /** Required level hint from the wiki (often `"0"` or a number string). */
  lvl: string | null
  /** Recommended level from the wiki. */
  lvlrec: string | null
  location: string | null
  /** Short story / summary; may contain `[[wiki]]` links. */
  legend: string | null
  /** Rewards text; may contain wiki markup. */
  reward: string | null
  /** e.g. `addon`, `change`, when present. */
  type: string | null
  aka: string | null
  implemented: string | null
}

/** TibiaWiki object (`Object` template); bazaar item list uses tier 3+ `upgradeclass` only; keys via {@link bazaarTradeItemKey}. */
export type ItemCatalogEntry = {
  slug: string
  name: string
  /** TibiaWiki `actualname` (lowercase). */
  actualname: string | null
  /** Wiki `upgradeclass` when the item is tiered; otherwise null. */
  upgradeclass: number | null
  /** Primary client id when present (first id if the wiki lists several). */
  itemid: string | null
  /** Required character level from TibiaWiki when present (used for bazaar tint only). */
  levelrequired: number | null
  primarytype: string | null
  objectclass: string | null
  slot: string | null
}

/** Key stored in `auction_featured_items.item_key` / `rarity_catalog` `item` metric (client object id). */
export function bazaarTradeItemKey(entry: ItemCatalogEntry): string | null {
  const k = entry.itemid?.trim()
  return k || null
}

/** JSON-safe shape for the web app (and SSR). */
export type PublicWikiCatalog = {
  achievements: AchievementCatalogEntry[]
  /** Same rows as `achievements`, keyed by storage slug (O(1) lookup). */
  achievementBySlug?: Record<string, AchievementCatalogEntry>
  bestiary: BestiaryCatalogEntry[]
  bosstiary: BosstiaryCatalogEntry[]
  outfits: OutfitCatalogEntry[]
  mounts: MountCatalogEntry[]
  items: ItemCatalogEntry[]
  quests: QuestCatalogEntry[]
}
