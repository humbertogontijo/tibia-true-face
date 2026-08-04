import { sql } from 'drizzle-orm'
import {
  pgTable,
  pgEnum,
  text,
  timestamp,
  boolean,
  integer,
  jsonb,
  primaryKey,
  uniqueIndex,
  index,
  bigserial,
  bigint,
  doublePrecision,
  real,
  smallint,
} from 'drizzle-orm/pg-core'
import { relations } from 'drizzle-orm'
import type { BossAppearanceState, BossChances, CharacterOutfit } from '@tibia-true-face/shared'
import { snowflakeColumn } from './snowflakeColumn'

const snowflakeId = () => sql`snowflake_id()`

/**
 * Scope for `compendium_*` junction rows: auction domain (`auction.id`) vs owner input (`characters.id`).
 * Write paths: `ingestInvariants.ts`.
 */
export const compendiumOwnerKindEnum = pgEnum('compendium_owner_kind', [
  'auction',
  'character',
])

/** Matches `compendium_owner_kind` enum; use for inserts/filters in application code. */
export const compendiumOwner = {
  auction: 'auction',
  character: 'character',
} as const

/** Tibia Data API v4 achievement entry (`character.achievements`). */
export type TibiaDataAchievementEntry = {
  name: string
  grade: number
  secret: boolean
}

/** Tibia Data API v4 other-characters entry. */
export type TibiaDataOtherCharacterEntry = {
  name: string
  world: string
  status: string
  deleted: boolean
  main: boolean
  traded: boolean
}

/** better-auth: user (camelCase columns are framework defaults). */
export const user = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('emailVerified').notNull().default(false),
  image: text('image'),
  createdAt: timestamp('createdAt', { mode: 'date' }).notNull().defaultNow(),
  updatedAt: timestamp('updatedAt', { mode: 'date' }).notNull().defaultNow(),
})

export const session = pgTable(
  'session',
  {
    id: text('id').primaryKey(),
    expiresAt: timestamp('expiresAt', { mode: 'date' }).notNull(),
    token: text('token').notNull().unique(),
    createdAt: timestamp('createdAt', { mode: 'date' }).notNull().defaultNow(),
    updatedAt: timestamp('updatedAt', { mode: 'date' }).notNull().defaultNow(),
    ipAddress: text('ipAddress'),
    userAgent: text('userAgent'),
    userId: text('userId')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
  },
  (t) => [index('session_userId_idx').on(t.userId)],
)

export const account = pgTable(
  'account',
  {
    id: text('id').primaryKey(),
    accountId: text('accountId').notNull(),
    providerId: text('providerId').notNull(),
    userId: text('userId')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    accessToken: text('accessToken'),
    refreshToken: text('refreshToken'),
    idToken: text('idToken'),
    accessTokenExpiresAt: timestamp('accessTokenExpiresAt', { mode: 'date' }),
    refreshTokenExpiresAt: timestamp('refreshTokenExpiresAt', { mode: 'date' }),
    scope: text('scope'),
    password: text('password'),
    createdAt: timestamp('createdAt', { mode: 'date' }).notNull().defaultNow(),
    updatedAt: timestamp('updatedAt', { mode: 'date' }).notNull().defaultNow(),
  },
  (t) => [index('account_userId_idx').on(t.userId)],
)

export const verification = pgTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: timestamp('expiresAt', { mode: 'date' }).notNull(),
  createdAt: timestamp('createdAt', { mode: 'date' }).defaultNow(),
  updatedAt: timestamp('updatedAt', { mode: 'date' }).defaultNow(),
})

/** Tibia.com character trade (auction) listing — domain `auction` / scraper tibia-official. */
export const auction = pgTable(
  'auction',
  {
    id: snowflakeColumn('id')
      .primaryKey()
      .default(snowflakeId()),
    auctionId: integer('auction_id').notNull().unique(),
    /** Normalized Tibia character name (matches `characters.name` when that row exists). */
    characterName: text('character_name').notNull(),
    /** Tibia Coins (Char Bazaar listing), not gold. */
    bidValue: integer('bid_value'),
    hasBeenBidded: boolean('has_been_bidded'),
    auctionEnd: timestamp('auction_end', { mode: 'date' }),
    htmlSha256: text('html_sha256'),
    world: text('world'),
    level: integer('level'),
    vocation: text('vocation'),
    sex: text('sex'),
    skills: jsonb('skills').$type<Record<string, number>>(),
    achievementPoints: integer('achievement_points'),
    bossPoints: integer('boss_points'),
    huntingTaskPoints: integer('hunting_task_points'),
    outfit: jsonb('outfit').$type<CharacterOutfit | null>(),
    charmExpansion: boolean('charm_expansion'),
    charmPointsTotal: integer('charm_points_total'),
    hirelingCount: integer('hireling_count'),
    hirelingJobs: integer('hireling_jobs'),
    hirelingOutfits: integer('hireling_outfits'),
    huntingSlot: boolean('hunting_slot'),
    preySlot: boolean('prey_slot'),
    animusMasteries: integer('animus_masteries'),
    imbuements: jsonb('imbuements').$type<string[] | null>(),
    quests: jsonb('quests').$type<string[] | null>(),
    items: jsonb('items').$type<{ itemKey: string; amount: number }[] | null>(),
    gemLesser: integer('gem_lesser'),
    gemRegular: integer('gem_regular'),
    gemGreater: integer('gem_greater'),
    greaterGems: jsonb('greater_gems').$type<string[] | null>(),
    createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { mode: 'date' }).notNull().defaultNow(),
  },
  (t) => [index('auction_character_name_idx').on(t.characterName)],
)

/**
 * Minimal identity + optional pointer to primary Tibia listing (`auction_id` → `auction.auction_id`).
 * Ingest: `auction_id` is set only after the matching `auction` row exists (see auctionPersist).
 */
export const characters = pgTable(
  'characters',
  {
    id: snowflakeColumn('id')
      .primaryKey()
      .default(snowflakeId()),
    name: text('name').notNull().unique(),
    /** Tibia listing id (same as `auction.auction_id`) for primary listing snapshot. */
    auctionId: integer('auction_id').references(() => auction.auctionId, {
      onDelete: 'set null',
    }),
    /** User-chosen display outfit (not listing snapshot; see `auction.outfit`). */
    outfit: jsonb('outfit').$type<CharacterOutfit | null>(),
    /**
     * Latest snapshot row in `character_data` (domain `character`). FK may be added in migration (ordering).
     */
    characterDataId: snowflakeColumn('character_data_id'),
    provenance: integer('provenance').notNull().default(0),
    sourceUpdatedAt: timestamp('source_updated_at', { mode: 'date' }),
    createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { mode: 'date' }).notNull().defaultNow(),
  },
  () => [],
)

/**
 * Tibia Data API v4 `/character/:name` snapshot (domain `character` / tibia-data).
 * Mapped columns + `extra` for fields not modelled here.
 */
export const characterData = pgTable(
  'character_data',
  {
    id: snowflakeColumn('id')
      .primaryKey()
      .default(snowflakeId()),
    characterId: snowflakeColumn('character_id')
      .notNull()
      .references(() => characters.id, { onDelete: 'cascade' }),
    /** `information.timestamp` from the API (merge vs `auction.auction_end`). */
    informationTimestamp: timestamp('information_timestamp', { mode: 'date' }).notNull(),
    name: text('name'),
    title: text('title'),
    unlockedTitles: integer('unlocked_titles'),
    sex: text('sex'),
    vocation: text('vocation'),
    level: integer('level'),
    world: text('world'),
    residence: text('residence'),
    achievementPoints: integer('achievement_points'),
    lastLogin: timestamp('last_login', { mode: 'date' }),
    accountStatus: text('account_status'),
    comment: text('comment'),
    guildName: text('guild_name'),
    guildRank: text('guild_rank'),
    accountCreated: timestamp('account_created', { mode: 'date' }),
    loyaltyTitle: text('loyalty_title'),
    achievements: jsonb('achievements').$type<TibiaDataAchievementEntry[] | null>(),
    otherCharacters: jsonb('other_characters').$type<TibiaDataOtherCharacterEntry[] | null>(),
    /** Root-level or nested API fields not stored in named columns. */
    extra: jsonb('extra').$type<Record<string, unknown> | null>(),
    createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { mode: 'date' }).notNull().defaultNow(),
    deletedAt: timestamp('deleted_at', { mode: 'date' }),
  },
  (t) => [
    index('character_data_character_id_idx').on(t.characterId),
    index('character_data_character_information_ts_idx').on(
      t.characterId,
      t.informationTimestamp,
    ),
  ],
)

/**
 * Tibia client achievement ids from auction rows or owner paste (character).
 */
export const compendiumAchievements = pgTable(
  'compendium_achievements',
  {
    ownerKind: compendiumOwnerKindEnum('owner_kind').notNull(),
    ownerId: snowflakeColumn('owner_id').notNull(),
    achievementId: text('achievement_id').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.ownerKind, t.ownerId, t.achievementId] }),
    index('compendium_achievements_achievement_id_idx').on(t.achievementId),
    index('compendium_achievements_owner_idx').on(t.ownerKind, t.ownerId),
  ],
)

export const compendiumBestiary = pgTable(
  'compendium_bestiary',
  {
    ownerKind: compendiumOwnerKindEnum('owner_kind').notNull(),
    ownerId: snowflakeColumn('owner_id').notNull(),
    slug: text('slug').notNull(),
    step: integer('step').notNull(),
    kills: integer('kills').notNull(),
    masteryUnlocked: boolean('mastery_unlocked').notNull().default(false),
  },
  (t) => [
    primaryKey({ columns: [t.ownerKind, t.ownerId, t.slug] }),
    index('compendium_bestiary_slug_idx').on(t.slug),
    index('compendium_bestiary_owner_idx').on(t.ownerKind, t.ownerId),
  ],
)

export const compendiumBosstiary = pgTable(
  'compendium_bosstiary',
  {
    ownerKind: compendiumOwnerKindEnum('owner_kind').notNull(),
    ownerId: snowflakeColumn('owner_id').notNull(),
    slug: text('slug').notNull(),
    step: integer('step').notNull(),
    kills: integer('kills').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.ownerKind, t.ownerId, t.slug] }),
    index('compendium_bosstiary_slug_idx').on(t.slug),
    index('compendium_bosstiary_owner_idx').on(t.ownerKind, t.ownerId),
  ],
)

/**
 * Rarity catalog: holder counts per metric + slug (rebuilt offline; compare reads + fills gaps live).
 * Metrics include achievement, bestiary, bosstiary, quest, item, outfit, mount.
 */
export const rarityCatalog = pgTable(
  'rarity_catalog',
  {
    metric: text('metric').notNull(),
    slug: text('slug').notNull(),
    holderCount: integer('holder_count').notNull(),
  },
  (t) => [primaryKey({ columns: [t.metric, t.slug] })],
)

/** Editorial “this entry is rare” markers; join to auction junction rows for filters. */
export const rarityCurated = pgTable(
  'rarity_curated',
  {
    domain: text('domain').notNull(),
    key: text('key').notNull(),
    note: text('note'),
  },
  (t) => [primaryKey({ columns: [t.domain, t.key] })],
)

export const auctionQuests = pgTable(
  'auction_quests',
  {
    auctionRowId: snowflakeColumn('auction_row_id')
      .notNull()
      .references(() => auction.id, { onDelete: 'cascade' }),
    questKey: text('quest_key').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.auctionRowId, t.questKey] }),
    index('auction_quests_quest_key_idx').on(t.questKey),
  ],
)

export const auctionFeaturedItems = pgTable(
  'auction_featured_items',
  {
    auctionRowId: snowflakeColumn('auction_row_id')
      .notNull()
      .references(() => auction.id, { onDelete: 'cascade' }),
    itemKey: text('item_key').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.auctionRowId, t.itemKey] }),
    index('auction_featured_items_item_key_idx').on(t.itemKey),
  ],
)

/** All tradeable character items from Item Summary (bazaar filters). */
export const auctionItems = pgTable(
  'auction_items',
  {
    auctionRowId: snowflakeColumn('auction_row_id')
      .notNull()
      .references(() => auction.id, { onDelete: 'cascade' }),
    itemKey: text('item_key').notNull(),
    amount: integer('amount').notNull().default(1),
  },
  (t) => [
    primaryKey({ columns: [t.auctionRowId, t.itemKey] }),
    index('auction_items_item_key_idx').on(t.itemKey),
  ],
)

export const auctionStoreItems = pgTable(
  'auction_store_items',
  {
    auctionRowId: snowflakeColumn('auction_row_id')
      .notNull()
      .references(() => auction.id, { onDelete: 'cascade' }),
    itemKey: text('item_key').notNull(),
    amount: integer('amount').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.auctionRowId, t.itemKey] }),
    index('auction_store_items_row_idx').on(t.auctionRowId),
    index('auction_store_items_item_key_idx').on(t.itemKey),
  ],
)

export const auctionOutfits = pgTable(
  'auction_outfits',
  {
    auctionRowId: snowflakeColumn('auction_row_id')
      .notNull()
      .references(() => auction.id, { onDelete: 'cascade' }),
    lookTypeId: text('look_type_id').notNull(),
    type: integer('type').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.auctionRowId, t.lookTypeId, t.type] }),
    index('auction_outfits_row_idx').on(t.auctionRowId),
  ],
)

export const auctionStoreOutfits = pgTable(
  'auction_store_outfits',
  {
    auctionRowId: snowflakeColumn('auction_row_id')
      .notNull()
      .references(() => auction.id, { onDelete: 'cascade' }),
    lookTypeId: text('look_type_id').notNull(),
    type: integer('type').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.auctionRowId, t.lookTypeId, t.type] }),
    index('auction_store_outfits_row_idx').on(t.auctionRowId),
  ],
)

export const auctionMounts = pgTable(
  'auction_mounts',
  {
    auctionRowId: snowflakeColumn('auction_row_id')
      .notNull()
      .references(() => auction.id, { onDelete: 'cascade' }),
    mountId: text('mount_id').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.auctionRowId, t.mountId] }),
    index('auction_mounts_row_idx').on(t.auctionRowId),
  ],
)

export const auctionStoreMounts = pgTable(
  'auction_store_mounts',
  {
    auctionRowId: snowflakeColumn('auction_row_id')
      .notNull()
      .references(() => auction.id, { onDelete: 'cascade' }),
    mountId: text('mount_id').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.auctionRowId, t.mountId] }),
    index('auction_store_mounts_row_idx').on(t.auctionRowId),
  ],
)

export const userCharacters = pgTable(
  'user_characters',
  {
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    characterId: snowflakeColumn('character_id')
      .notNull()
      .references(() => characters.id, { onDelete: 'cascade' }),
    verificationToken: text('verification_token').notNull(),
    verifiedAt: timestamp('verified_at', { mode: 'date' }),
    verificationAttempts: integer('verification_attempts').notNull().default(0),
    createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.characterId] }),
    uniqueIndex('user_characters_token_unique').on(t.verificationToken),
  ],
)

/** Key/value flags for worker idempotency (past-list ingest, tibiamaps archive backfill, …). */
export const auctionWorkerState = pgTable('auction_worker_state', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
})

/**
 * Per-world boss tracker payload (exevo-shaped JSON). Written by
 * the `bazaar_kill_statistics` job on the `kill_statistics` queue; read via Hono `GET /boss-chances/...`.
 */
export const bossChances = pgTable(
  'boss_chances',
  {
    worldName: text('world_name').primaryKey(),
    payload: jsonb('payload').$type<BossChances>().notNull(),
    updatedAt: timestamp('updated_at', { mode: 'date' }).notNull().defaultNow(),
  },
  (t) => [index('boss_chances_updated_at_idx').on(t.updatedAt)],
)

/**
 * Per-world appearance history (kill stats → exevo `BossStatistics` JSON).
 * Used to compute `boss_chances` payload.
 */
export const bossAppearanceState = pgTable(
  'boss_appearance_state',
  {
    worldName: text('world_name').primaryKey(),
    payload: jsonb('payload').$type<BossAppearanceState>().notNull(),
    updatedAt: timestamp('updated_at', { mode: 'date' }).notNull().defaultNow(),
  },
  (t) => [index('boss_appearance_state_updated_at_idx').on(t.updatedAt)],
)

export type MiniWorldChangeNotificationRow = {
  notificationId: number
  title: string
  body: string
  ruleIds: string[]
}

/** Per-world active mini world change titles from Tibia Observer (server save snapshot). */
export const miniWorldChangeState = pgTable(
  'mini_world_change_state',
  {
    worldName: text('world_name').primaryKey(),
    activeTitles: jsonb('active_titles').$type<string[]>().notNull(),
    notifications: jsonb('notifications')
      .$type<MiniWorldChangeNotificationRow[]>()
      .notNull()
      .default([]),
    maxNotificationId: integer('max_notification_id').notNull().default(0),
    bootDetectedAt: timestamp('boot_detected_at', { mode: 'date' }),
    observedAt: timestamp('observed_at', { mode: 'date' }).notNull().defaultNow(),
  },
  (t) => [index('mini_world_change_state_observed_at_idx').on(t.observedAt)],
)

/**
 * Community (or seed) Tibia Observer session used for MWC rules / boot detection
 * and raid tracking on fully unlocked worlds.
 * Bearer is AES-GCM encrypted (`v1.…`) with OBSERVER_TOKEN_ENCRYPTION_KEY.
 */
export type ObserverConnectionStatus = 'active' | 'auth_failed' | 'revoked'

export type RaidAnnouncementRow = {
  raidId: string
  announcementDate: string
  startDate: string
  areaName: string
  subareaName: string
  ruleIds: string[]
}

export const raidState = pgTable(
  'raid_state',
  {
    worldName: text('world_name').primaryKey(),
    announcements: jsonb('announcements').$type<RaidAnnouncementRow[]>().notNull().default([]),
    observedAt: timestamp('observed_at', { mode: 'date' }).notNull().defaultNow(),
  },
  (t) => [index('raid_state_observed_at_idx').on(t.observedAt)],
)

/** Singleton row key for today’s global boosted creature + boss. */
export const DAILY_BOOSTS_ROW_ID = 'current' as const

export const dailyBoosts = pgTable('daily_boosts', {
  id: text('id').primaryKey().default(DAILY_BOOSTS_ROW_ID),
  boostedCreatureName: text('boosted_creature_name'),
  boostedCreatureFileName: text('boosted_creature_file_name'),
  boostedBossName: text('boosted_boss_name'),
  boostedBossFileName: text('boosted_boss_file_name'),
  observedAt: timestamp('observed_at', { mode: 'date' }).notNull().defaultNow(),
})

export const observerConnection = pgTable(
  'observer_connection',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    deviceIdentification: text('device_identification').notNull(),
    bearerTokenEncrypted: text('bearer_token_encrypted').notNull(),
    status: text('status').$type<ObserverConnectionStatus>().notNull().default('active'),
    /** Assigned MWC worlds for this connection (max 5 / CipSoft). */
    worlds: jsonb('worlds').$type<string[]>().notNull().default([]),
    /** Assigned raid worlds (per-connection rule slots; multi-account ok for same world). */
    raidWorlds: jsonb('raid_worlds').$type<string[]>().notNull().default([]),
    lastOkAt: timestamp('last_ok_at', { mode: 'date' }),
    lastError: text('last_error'),
    lastRefreshedAt: timestamp('last_refreshed_at', { mode: 'date' }),
    /** Server-save instant (ms) for which MWC rules were last ensured. */
    rulesEnsuredForSsMs: bigint('rules_ensured_for_ss_ms', { mode: 'number' }),
    /** When raid notification rules were last pushed for `raidWorlds`. */
    raidRulesEnsuredAt: timestamp('raid_rules_ensured_at', { mode: 'date' }),
    createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { mode: 'date' }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('observer_connection_user_id_unique').on(t.userId),
    index('observer_connection_status_idx').on(t.status),
  ],
)

/** TibiaWiki `achievement` domain (columns mirror {@link AchievementCatalogEntry}; unmapped keys in `extra`). */
export const achievement = pgTable('achievement', {
  slug: text('slug').primaryKey(),
  name: text('name').notNull(),
  grade: integer('grade'),
  points: integer('points'),
  secret: boolean('secret').notNull().default(false),
  description: text('description'),
  spoiler: text('spoiler'),
  createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { mode: 'date' }).notNull().defaultNow(),
  deletedAt: timestamp('deleted_at', { mode: 'date' }),
  extra: jsonb('extra').$type<Record<string, unknown> | null>(),
})

export const outfit = pgTable('outfit', {
  name: text('name').primaryKey(),
  maleId: text('male_id'),
  femaleId: text('female_id'),
  primarytype: text('primarytype'),
  premium: boolean('premium'),
  achievement: text('achievement'),
  bought: boolean('bought'),
  createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { mode: 'date' }).notNull().defaultNow(),
  deletedAt: timestamp('deleted_at', { mode: 'date' }),
  extra: jsonb('extra').$type<Record<string, unknown> | null>(),
})

export const quest = pgTable('quest', {
  slug: text('slug').primaryKey(),
  name: text('name').notNull(),
  premium: boolean('premium'),
  lvl: text('lvl'),
  lvlrec: text('lvlrec'),
  location: text('location'),
  legend: text('legend'),
  reward: text('reward'),
  type: text('type'),
  aka: text('aka'),
  implemented: text('implemented'),
  createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { mode: 'date' }).notNull().defaultNow(),
  deletedAt: timestamp('deleted_at', { mode: 'date' }),
  extra: jsonb('extra').$type<Record<string, unknown> | null>(),
})

export const item = pgTable('item', {
  slug: text('slug').primaryKey(),
  name: text('name').notNull(),
  actualname: text('actualname'),
  upgradeclass: integer('upgradeclass'),
  itemid: text('itemid'),
  levelrequired: integer('levelrequired'),
  primarytype: text('primarytype'),
  objectclass: text('objectclass'),
  slot: text('slot'),
  createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { mode: 'date' }).notNull().defaultNow(),
  deletedAt: timestamp('deleted_at', { mode: 'date' }),
  extra: jsonb('extra').$type<Record<string, unknown> | null>(),
})

export const mount = pgTable('mount', {
  slug: text('slug').primaryKey(),
  name: text('name').notNull(),
  mountId: text('mount_id'),
  speed: integer('speed'),
  achievement: text('achievement'),
  bought: boolean('bought'),
  createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { mode: 'date' }).notNull().defaultNow(),
  deletedAt: timestamp('deleted_at', { mode: 'date' }),
  extra: jsonb('extra').$type<Record<string, unknown> | null>(),
})

export const bestiary = pgTable('bestiary', {
  slug: text('slug').primaryKey(),
  name: text('name').notNull(),
  bestiaryClass: text('bestiary_class'),
  bestiaryLevel: text('bestiary_level'),
  creatureclass: text('creatureclass'),
  location: text('location'),
  createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { mode: 'date' }).notNull().defaultNow(),
  deletedAt: timestamp('deleted_at', { mode: 'date' }),
  extra: jsonb('extra').$type<Record<string, unknown> | null>(),
})

export const bosstiary = pgTable('bosstiary', {
  slug: text('slug').primaryKey(),
  name: text('name').notNull(),
  bosstiaryClass: text('bosstiary_class'),
  creatureclass: text('creatureclass'),
  location: text('location'),
  createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { mode: 'date' }).notNull().defaultNow(),
  deletedAt: timestamp('deleted_at', { mode: 'date' }),
  extra: jsonb('extra').$type<Record<string, unknown> | null>(),
})

/** Singleton sync rows for Tibia Data API domains (extend columns as pipelines land). */
function tibiaDataSyncSingleton(tableName: string) {
  return pgTable(tableName, {
    id: text('id').primaryKey().default('singleton'),
    lastSyncedAt: timestamp('last_synced_at', { mode: 'date' }),
    createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { mode: 'date' }).notNull().defaultNow(),
    deletedAt: timestamp('deleted_at', { mode: 'date' }),
    extra: jsonb('extra').$type<Record<string, unknown> | null>(),
  })
}

/**
 * One row per point-stats rebuild. Old rows are deleted on rebuild (CASCADE to children).
 * Cohort summaries, histograms, and per-character share/tier for statistics and card tinting.
 */
export const pointStatsRun = pgTable('point_stats_run', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  finishedAt: timestamp('finished_at', { mode: 'date' }).notNull().defaultNow(),
  cohortCount: integer('cohort_count').notNull(),
})

/** Per-character point stats for one run. Indexes mirror `0003_point_stats.sql` (SQL uses DESC NULLS LAST). */
export const characterPointStats = pgTable(
  'character_point_stats',
  {
    runId: bigint('run_id', { mode: 'number' })
      .notNull()
      .references(() => pointStatsRun.id, { onDelete: 'cascade' }),
    characterId: snowflakeColumn('character_id')
      .notNull()
      .references(() => characters.id, { onDelete: 'cascade' }),
    worldMerged: text('world_merged'),
    vocationMerged: text('vocation_merged'),
    achievementMerged: integer('achievement_merged'),
    huntingMerged: integer('hunting_merged'),
    charmMerged: integer('charm_merged'),
    bossMerged: integer('boss_merged'),
    animusMerged: integer('animus_merged'),
    gemsMerged: integer('gems_merged'),
    achievementShare: real('achievement_share'),
    huntingShare: real('hunting_share'),
    charmShare: real('charm_share'),
    bossShare: real('boss_share'),
    animusShare: real('animus_share'),
    gemsShare: real('gems_share'),
    achievementTier: text('achievement_tier'),
    huntingTier: text('hunting_tier'),
    charmTier: text('charm_tier'),
    bossTier: text('boss_tier'),
    animusTier: text('animus_tier'),
    gemsTier: text('gems_tier'),
  },
  (t) => [
    primaryKey({ columns: [t.runId, t.characterId] }),
    index('character_point_stats_run_world_achievement_idx').on(
      t.runId,
      t.worldMerged,
      t.achievementMerged,
    ),
    index('character_point_stats_run_world_hunting_idx').on(
      t.runId,
      t.worldMerged,
      t.huntingMerged,
    ),
    index('character_point_stats_run_world_charm_idx').on(t.runId, t.worldMerged, t.charmMerged),
    index('character_point_stats_run_world_boss_idx').on(t.runId, t.worldMerged, t.bossMerged),
    index('character_point_stats_run_world_animus_idx').on(t.runId, t.worldMerged, t.animusMerged),
    index('character_point_stats_run_world_gems_idx').on(t.runId, t.worldMerged, t.gemsMerged),
  ],
)

export const pointStatsGlobal = pgTable(
  'point_stats_global',
  {
    runId: bigint('run_id', { mode: 'number' })
      .notNull()
      .references(() => pointStatsRun.id, { onDelete: 'cascade' }),
    stat: text('stat').notNull(),
    nNonNull: integer('n_non_null').notNull(),
    minVal: integer('min_val'),
    maxVal: integer('max_val'),
    p25: doublePrecision('p25'),
    p50: doublePrecision('p50'),
    p75: doublePrecision('p75'),
    p90: doublePrecision('p90'),
  },
  (t) => [primaryKey({ columns: [t.runId, t.stat] })],
)

export const pointStatsHistogram = pgTable(
  'point_stats_histogram',
  {
    runId: bigint('run_id', { mode: 'number' })
      .notNull()
      .references(() => pointStatsRun.id, { onDelete: 'cascade' }),
    stat: text('stat').notNull(),
    bucketIndex: smallint('bucket_index').notNull(),
    bucketLo: integer('bucket_lo'),
    bucketHi: integer('bucket_hi'),
    count: integer('count').notNull(),
  },
  (t) => [primaryKey({ columns: [t.runId, t.stat, t.bucketIndex] })],
)

export const pointStatsLeader = pgTable(
  'point_stats_leader',
  {
    runId: bigint('run_id', { mode: 'number' })
      .notNull()
      .references(() => pointStatsRun.id, { onDelete: 'cascade' }),
    stat: text('stat').notNull(),
    rank: integer('rank').notNull(),
    characterId: snowflakeColumn('character_id')
      .notNull()
      .references(() => characters.id, { onDelete: 'cascade' }),
    value: integer('value'),
  },
  (t) => [
    primaryKey({ columns: [t.runId, t.stat, t.rank] }),
    index('point_stats_leader_character_idx').on(t.characterId),
  ],
)

export const world = tibiaDataSyncSingleton('world')
export const boostableBosses = tibiaDataSyncSingleton('boostable_bosses')
export const creature = tibiaDataSyncSingleton('creature')
export const fansite = tibiaDataSyncSingleton('fansite')
export const guild = tibiaDataSyncSingleton('guild')
export const house = tibiaDataSyncSingleton('house')
export const news = tibiaDataSyncSingleton('news')
export const spell = tibiaDataSyncSingleton('spell')

export const userRelations = relations(user, ({ many }) => ({
  sessions: many(session),
  accounts: many(account),
  userCharacters: many(userCharacters),
  observerConnections: many(observerConnection),
}))

export const observerConnectionRelations = relations(observerConnection, ({ one }) => ({
  user: one(user, { fields: [observerConnection.userId], references: [user.id] }),
}))

export const charactersRelations = relations(characters, ({ many, one }) => ({
  auctionListing: one(auction, {
    fields: [characters.auctionId],
    references: [auction.auctionId],
  }),
  userLinks: many(userCharacters),
  characterDataRows: many(characterData),
  characterDataSnapshot: one(characterData, {
    fields: [characters.characterDataId],
    references: [characterData.id],
  }),
}))

export const characterDataRelations = relations(characterData, ({ one }) => ({
  character: one(characters, {
    fields: [characterData.characterId],
    references: [characters.id],
  }),
}))

export const auctionRelations = relations(auction, ({ one, many }) => ({
  character: one(characters, {
    fields: [auction.characterName],
    references: [characters.name],
  }),
  storeItems: many(auctionStoreItems),
  outfits: many(auctionOutfits),
  storeOutfits: many(auctionStoreOutfits),
  mounts: many(auctionMounts),
  storeMounts: many(auctionStoreMounts),
  quests: many(auctionQuests),
  featuredItems: many(auctionFeaturedItems),
  items: many(auctionItems),
}))

export const userCharactersRelations = relations(userCharacters, ({ one }) => ({
  user: one(user, { fields: [userCharacters.userId], references: [user.id] }),
  character: one(characters, {
    fields: [userCharacters.characterId],
    references: [characters.id],
  }),
}))
