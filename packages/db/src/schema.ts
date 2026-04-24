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
} from 'drizzle-orm/pg-core'
import { relations } from 'drizzle-orm'
import type { BossAppearanceState, BossChances, CharacterOutfit } from '@tibiagram/shared'
import { snowflakeColumn } from './snowflakeColumn'

const snowflakeId = () => sql`snowflake_id()`

/**
 * Scope for `compendium_*` junction rows: bazaar listing (`auctions.id`) vs owner input (`characters.id`).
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

export const auctions = pgTable(
  'auctions',
  {
    id: snowflakeColumn('id')
      .primaryKey()
      .default(snowflakeId()),
    auctionId: integer('auction_id').notNull().unique(),
    /** Normalized Tibia character name (matches `characters.name` when that row exists). */
    characterName: text('character_name').notNull(),
    bidValue: integer('bid_value'),
    hasBeenBidded: boolean('has_been_bidded'),
    auctionEnd: timestamp('auction_end', { mode: 'date' }),
    scrapedAt: timestamp('scraped_at', { mode: 'date' }).notNull().defaultNow(),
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
    transfer: boolean('transfer'),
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
    items: jsonb('items').$type<string[] | null>(),
    gemLesser: integer('gem_lesser'),
    gemRegular: integer('gem_regular'),
    gemGreater: integer('gem_greater'),
    greaterGems: jsonb('greater_gems').$type<string[] | null>(),
    createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { mode: 'date' }).notNull().defaultNow(),
  },
  (t) => [index('auctions_character_name_idx').on(t.characterName)],
)

/**
 * Minimal identity + optional pointer to primary Tibia listing (`auction_id`).
 * Ingest: `auction_id` is set only after the matching `auctions` row exists (see bazaarPersist).
 */
export const characters = pgTable(
  'characters',
  {
    id: snowflakeColumn('id')
      .primaryKey()
      .default(snowflakeId()),
    name: text('name').notNull().unique(),
    /** Tibia listing id (same as `auctions.auction_id`) for primary bazaar snapshot. */
    auctionId: integer('auction_id').references(() => auctions.auctionId, {
      onDelete: 'set null',
    }),
    /** User-chosen display outfit (not bazaar snapshot; see `auctions.outfit`). */
    outfit: jsonb('outfit').$type<CharacterOutfit | null>(),
    /**
     * Latest successful Tibia Data API snapshot row in `character_tibia_data`.
     * DB FK added after `character_tibia_data` (see migration) to avoid circular DDL.
     */
    tibiaDataId: snowflakeColumn('tibia_data_id'),
    provenance: integer('provenance').notNull().default(0),
    sourceUpdatedAt: timestamp('source_updated_at', { mode: 'date' }),
    createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { mode: 'date' }).notNull().defaultNow(),
  },
  () => [],
)

/** One Tibia Data API v4 `/character/:name` successful response snapshot (columns map API fields only). */
export const characterTibiaData = pgTable(
  'character_tibia_data',
  {
    id: snowflakeColumn('id')
      .primaryKey()
      .default(snowflakeId()),
    characterId: snowflakeColumn('character_id')
      .notNull()
      .references(() => characters.id, { onDelete: 'cascade' }),
    /** `information.timestamp` from the API (merge vs `auctions.auction_end`). */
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
    createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { mode: 'date' }).notNull().defaultNow(),
  },
  (t) => [
    index('character_tibia_data_character_id_idx').on(t.characterId),
    index('character_tibia_data_character_information_ts_idx').on(
      t.characterId,
      t.informationTimestamp,
    ),
  ],
)

/**
 * Achievement slugs from bazaar (`owner_kind` auction + `owner_id` = `auctions.id`) or owner paste (character).
 */
export const compendiumAchievements = pgTable(
  'compendium_achievements',
  {
    ownerKind: compendiumOwnerKindEnum('owner_kind').notNull(),
    ownerId: snowflakeColumn('owner_id').notNull(),
    slug: text('slug').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.ownerKind, t.ownerId, t.slug] }),
    index('compendium_achievements_slug_idx').on(t.slug),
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
    displayName: text('display_name'),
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
    displayName: text('display_name'),
  },
  (t) => [
    primaryKey({ columns: [t.ownerKind, t.ownerId, t.slug] }),
    index('compendium_bosstiary_slug_idx').on(t.slug),
    index('compendium_bosstiary_owner_idx').on(t.ownerKind, t.ownerId),
  ],
)

/**
 * Rarity catalog: holder counts per metric + slug (rebuilt offline; compare reads + fills gaps live).
 * Metrics include achievement, bestiary, bosstiary, quest, item, outfit_male, outfit_female, mount.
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
      .references(() => auctions.id, { onDelete: 'cascade' }),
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
      .references(() => auctions.id, { onDelete: 'cascade' }),
    itemKey: text('item_key').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.auctionRowId, t.itemKey] }),
    index('auction_featured_items_item_key_idx').on(t.itemKey),
  ],
)

export const auctionStoreItems = pgTable(
  'auction_store_items',
  {
    auctionRowId: snowflakeColumn('auction_row_id')
      .notNull()
      .references(() => auctions.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    amount: integer('amount').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.auctionRowId, t.name] }),
    index('auction_store_items_row_idx').on(t.auctionRowId),
  ],
)

export const auctionOutfits = pgTable(
  'auction_outfits',
  {
    auctionRowId: snowflakeColumn('auction_row_id')
      .notNull()
      .references(() => auctions.id, { onDelete: 'cascade' }),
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
      .references(() => auctions.id, { onDelete: 'cascade' }),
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
      .references(() => auctions.id, { onDelete: 'cascade' }),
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
      .references(() => auctions.id, { onDelete: 'cascade' }),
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

/** Key/value flags for bazaar worker idempotency (e.g. one-time past-list ingest). */
export const bazaarWorkerState = pgTable('bazaar_worker_state', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
})

/**
 * Per-world boss tracker payload (exevo-shaped JSON). Written by the
 * `boss_chances_rebuild` Graphile job; read via Hono `GET /boss-chances/...`.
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

export const userRelations = relations(user, ({ many }) => ({
  sessions: many(session),
  accounts: many(account),
  userCharacters: many(userCharacters),
}))

export const charactersRelations = relations(characters, ({ many, one }) => ({
  auctions: many(auctions),
  userLinks: many(userCharacters),
  tibiaDataRows: many(characterTibiaData),
  tibiaData: one(characterTibiaData, {
    fields: [characters.tibiaDataId],
    references: [characterTibiaData.id],
  }),
}))

export const characterTibiaDataRelations = relations(characterTibiaData, ({ one }) => ({
  character: one(characters, {
    fields: [characterTibiaData.characterId],
    references: [characters.id],
  }),
}))

export const auctionsRelations = relations(auctions, ({ one, many }) => ({
  character: one(characters, {
    fields: [auctions.characterName],
    references: [characters.name],
  }),
  storeItems: many(auctionStoreItems),
  outfits: many(auctionOutfits),
  storeOutfits: many(auctionStoreOutfits),
  mounts: many(auctionMounts),
  storeMounts: many(auctionStoreMounts),
  quests: many(auctionQuests),
  featuredItems: many(auctionFeaturedItems),
}))

export const userCharactersRelations = relations(userCharacters, ({ one }) => ({
  user: one(user, { fields: [userCharacters.userId], references: [user.id] }),
  character: one(characters, {
    fields: [userCharacters.characterId],
    references: [characters.id],
  }),
}))
