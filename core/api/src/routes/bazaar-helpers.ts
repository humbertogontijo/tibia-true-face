import {
  and,
  asc,
  eq,
  inArray,
  sql,
  type SQL,
} from 'drizzle-orm'
import {
  auction,
  auctionFeaturedItems,
  auctionItems,
  auctionMounts,
  auctionOutfits,
  auctionStoreItems,
  auctionStoreMounts,
  auctionStoreOutfits,
  characters,
  compendiumOwner,
} from '@tibia-true-face/db/schema'
import {
  auctionOutfitDbTypesForTierFilter,
  type BazaarSkillFilterKey,
} from '@tibia-true-face/shared'
import type { PublicPointStatSnapshot } from '@tibia-true-face/shared'
import { lookupWorldMetaByAuctionWorld } from '@tibia-true-face/tibia-data'
import { db } from '../lib/db'

export function bazaarSkillValueExpr(key: BazaarSkillFilterKey): SQL {
  const j = auction.skills
  switch (key) {
    case 'axe':
      return sql`COALESCE((${j}->>'axe')::double precision, 0)`
    case 'club':
      return sql`COALESCE((${j}->>'club')::double precision, 0)`
    case 'distance':
      return sql`COALESCE((${j}->>'distance')::double precision, 0)`
    case 'fishing':
      return sql`COALESCE((${j}->>'fishing')::double precision, 0)`
    case 'fist':
      return sql`COALESCE((${j}->>'fist')::double precision, 0)`
    case 'magic':
      return sql`COALESCE((${j}->>'magic')::double precision, 0)`
    case 'shielding':
      return sql`COALESCE((${j}->>'shielding')::double precision, 0)`
    case 'sword':
      return sql`COALESCE((${j}->>'sword')::double precision, 0)`
  }
}

export function combineAnd(conditions: SQL[]): SQL | undefined {
  if (conditions.length === 0) return undefined
  if (conditions.length === 1) return conditions[0]
  return and(...(conditions as [SQL, ...SQL[]]))
}

/** `compendium_*` junction on auction row; callers combine with AND via multiple predicates. */
export type BazaarCompendiumSlugTable =
  | 'compendium_achievements'
  | 'compendium_bestiary'
  | 'compendium_bosstiary'

/** Correlated EXISTS: this auction owns the achievement id in compendium (AND across predicates). */
export function bazaarCompendiumAchievementExists(achievementId: string): SQL {
  return sql`EXISTS (
    SELECT 1 FROM compendium_achievements cx
    WHERE cx.owner_kind = ${compendiumOwner.auction}::compendium_owner_kind
    AND cx.owner_id = ${auction.id}
    AND cx.achievement_id = ${achievementId}
  )`
}

/** Correlated EXISTS: this auction owns the slug in the given compendium table (AND across predicates). */
export function bazaarCompendiumSlugExists(
  table: Exclude<BazaarCompendiumSlugTable, 'compendium_achievements'>,
  slug: string,
): SQL {
  return sql`EXISTS (
    SELECT 1 FROM ${sql.raw(table)} cx
    WHERE cx.owner_kind = ${compendiumOwner.auction}::compendium_owner_kind
    AND cx.owner_id = ${auction.id}
    AND cx.slug = ${slug}
  )`
}

export function bazaarAuctionMountExists(store: boolean, mountId: string): SQL {
  if (store) {
    return sql`EXISTS (
      SELECT 1 FROM auction_store_mounts jx
      WHERE jx.auction_row_id = ${auction.id} AND jx.mount_id = ${mountId}
    )`
  }
  return sql`EXISTS (
    SELECT 1 FROM auction_mounts jx
    WHERE jx.auction_row_id = ${auction.id} AND jx.mount_id = ${mountId}
  )`
}

export function bazaarAuctionQuestExists(questKey: string): SQL {
  return sql`EXISTS (
    SELECT 1 FROM auction_quests jx
    WHERE jx.auction_row_id = ${auction.id} AND jx.quest_key = ${questKey}
  )`
}

export function bazaarAuctionCharacterItemExists(itemKey: string): SQL {
  return sql`EXISTS (
    SELECT 1 FROM auction_items jx
    WHERE jx.auction_row_id = ${auction.id} AND jx.item_key = ${itemKey}
  )`
}

/**
 * Trade outfit addon tier filter (`parseOutfitFilterKey` keys). One selected outfit → one EXISTS;
 * multiple selections combine with AND in the caller.
 */
export function bazaarAuctionOutfitTierExists(opts: {
  store: boolean
  lookTypeIds: string[]
  tier: number
}): SQL {
  const { store, lookTypeIds, tier } = opts
  const inList = sql.join(lookTypeIds.map((id) => sql`${id}`), sql`, `)
  const typeList = sql.join(
    auctionOutfitDbTypesForTierFilter(tier).map((t) => sql`${t}`),
    sql`, `,
  )
  if (store) {
    return sql`EXISTS (
      SELECT 1 FROM auction_store_outfits jx
      WHERE jx.auction_row_id = ${auction.id}
      AND jx.type IN (${typeList})
      AND jx.look_type_id IN (${inList})
    )`
  }
  return sql`EXISTS (
    SELECT 1 FROM auction_outfits jx
    WHERE jx.auction_row_id = ${auction.id}
    AND jx.type IN (${typeList})
    AND jx.look_type_id IN (${inList})
  )`
}

/**
 * Outfit filter keys: `look_type_id:tier` or `id|id:tier` when male/female differ (tier 0–3).
 * Tier matches Tibia addon semantics: type 3 counts for tiers 1–3; types 1–3 imply base, so tier 0
 * matches any addon state (DB types 0–3).
 */
export function parseOutfitFilterKey(key: string): {
  lookTypeIds: string[]
  tier: number
} | null {
  const lastColon = key.lastIndexOf(':')
  if (lastColon <= 0) return null
  const left = key.slice(0, lastColon).trim()
  const tierRaw = key.slice(lastColon + 1).trim()
  const tier = Number.parseInt(tierRaw, 10)
  if (!Number.isFinite(tier) || tier < 0 || tier > 3) return null
  const lookTypeIds = left
    .split('|')
    .map((s) => s.trim())
    .filter(Boolean)
  if (lookTypeIds.length === 0) return null
  return { lookTypeIds, tier }
}

export type Listing = typeof auction.$inferSelect
export type Char = typeof characters.$inferSelect

export type CatalogCounts = {
  outfitCount: number
  storeOutfitCount: number
  mountCount: number
  storeMountCount: number
  storeLineCount: number
}

export function serializeAuctionListCharacter(
  listing: Listing,
  c: Char | null,
  counts: CatalogCounts,
  questPopulationPctByKey?: Map<string, number>,
  pointStatSnapshot?: PublicPointStatSnapshot,
  featuredItemKeys?: readonly string[],
) {
  const featuredItems = (featuredItemKeys ?? []).slice(0, 4)
  const rawQuests = listing.quests ?? []
  const questLines = Array.isArray(rawQuests)
    ? rawQuests
        .filter((s): s is string => typeof s === 'string' && s.trim() !== '')
        .slice(0, 80)
    : []
  const questPopulationPcts = questPopulationPctByKey
    ? questLines.map((key) => questPopulationPctByKey.get(key) ?? null)
    : undefined
  const name = c?.name ?? listing.characterName
  const worldMeta = lookupWorldMetaByAuctionWorld(listing.world)
  const battleyeDate = worldMeta?.battleyeDate ?? null
  const transferType = worldMeta?.transferType ?? null
  const transfer =
    transferType != null ? (transferType === 'regular' ? true : false) : null
  return {
    id: c != null ? String(c.id) : null,
    name,
    world: listing.world,
    level: listing.level,
    vocation: listing.vocation,
    sex: listing.sex,
    skills: listing.skills,
    achievementPoints: listing.achievementPoints,
    bossPoints: listing.bossPoints,
    huntingTaskPoints: listing.huntingTaskPoints,
    outfit: listing.outfit,
    profileAuctionEnd: listing.auctionEnd?.toISOString() ?? null,
    battleyeDate,
    transferType,
    transfer,
    charmExpansion: listing.charmExpansion,
    charmPointsTotal: listing.charmPointsTotal,
    hirelingCount: listing.hirelingCount,
    hirelingJobs: listing.hirelingJobs,
    hirelingOutfits: listing.hirelingOutfits,
    huntingSlot: listing.huntingSlot,
    preySlot: listing.preySlot,
    animusMasteries: listing.animusMasteries,
    imbuements: listing.imbuements,
    gemLesser: listing.gemLesser,
    gemRegular: listing.gemRegular,
    gemGreater: listing.gemGreater,
    featuredItems,
    ...(questLines.length > 0 ? { questLines } : {}),
    ...(questPopulationPcts != null ? { questPopulationPcts } : {}),
    outfitCount: counts.outfitCount,
    storeOutfitCount: counts.storeOutfitCount,
    mountCount: counts.mountCount,
    storeMountCount: counts.storeMountCount,
    storeLineCount: counts.storeLineCount,
    provenance: c?.provenance ?? 0,
    sourceUpdatedAt: c?.sourceUpdatedAt?.toISOString() ?? null,
    createdAt: (c?.createdAt ?? listing.createdAt).toISOString(),
    updatedAt: (c?.updatedAt ?? listing.updatedAt).toISOString(),
    ...(pointStatSnapshot != null ? { pointStatSnapshot } : {}),
  }
}

export async function catalogCountsByAuctionRowIds(
  ids: string[],
): Promise<Map<string, CatalogCounts>> {
  const empty = (): CatalogCounts => ({
    outfitCount: 0,
    storeOutfitCount: 0,
    mountCount: 0,
    storeMountCount: 0,
    storeLineCount: 0,
  })
  const m = new Map<string, CatalogCounts>()
  for (const id of ids) m.set(id, empty())
  if (ids.length === 0) return m

  const [outfits, storeOutfits, mounts, storeMounts, storeItems] = await Promise.all([
    db
      .select({
        rid: auctionOutfits.auctionRowId,
        n: sql<number>`count(*)::int`.mapWith(Number),
      })
      .from(auctionOutfits)
      .where(inArray(auctionOutfits.auctionRowId, ids))
      .groupBy(auctionOutfits.auctionRowId),
    db
      .select({
        rid: auctionStoreOutfits.auctionRowId,
        n: sql<number>`count(*)::int`.mapWith(Number),
      })
      .from(auctionStoreOutfits)
      .where(inArray(auctionStoreOutfits.auctionRowId, ids))
      .groupBy(auctionStoreOutfits.auctionRowId),
    db
      .select({
        rid: auctionMounts.auctionRowId,
        n: sql<number>`count(*)::int`.mapWith(Number),
      })
      .from(auctionMounts)
      .where(inArray(auctionMounts.auctionRowId, ids))
      .groupBy(auctionMounts.auctionRowId),
    db
      .select({
        rid: auctionStoreMounts.auctionRowId,
        n: sql<number>`count(*)::int`.mapWith(Number),
      })
      .from(auctionStoreMounts)
      .where(inArray(auctionStoreMounts.auctionRowId, ids))
      .groupBy(auctionStoreMounts.auctionRowId),
    db
      .select({
        rid: auctionStoreItems.auctionRowId,
        n: sql<number>`count(*)::int`.mapWith(Number),
      })
      .from(auctionStoreItems)
      .where(inArray(auctionStoreItems.auctionRowId, ids))
      .groupBy(auctionStoreItems.auctionRowId),
  ])

  const bump = (rid: string, patch: Partial<CatalogCounts>) => {
    const cur = m.get(rid) ?? empty()
    m.set(rid, { ...cur, ...patch })
  }
  for (const r of outfits) bump(String(r.rid), { outfitCount: r.n })
  for (const r of storeOutfits) bump(String(r.rid), { storeOutfitCount: r.n })
  for (const r of mounts) bump(String(r.rid), { mountCount: r.n })
  for (const r of storeMounts) bump(String(r.rid), { storeMountCount: r.n })
  for (const r of storeItems) bump(String(r.rid), { storeLineCount: r.n })

  return m
}

/** Seller-picked highlight item keys for bazaar list cards (up to four per listing). */
export async function featuredItemsByAuctionRowIds(
  ids: readonly string[],
): Promise<Map<string, string[]>> {
  const m = new Map<string, string[]>()
  if (ids.length === 0) return m
  const rows = await db
    .select({
      rid: auctionFeaturedItems.auctionRowId,
      itemKey: auctionFeaturedItems.itemKey,
    })
    .from(auctionFeaturedItems)
    .where(inArray(auctionFeaturedItems.auctionRowId, [...ids]))
    .orderBy(asc(auctionFeaturedItems.itemKey))
  for (const row of rows) {
    const rid = String(row.rid)
    const list = m.get(rid) ?? []
    if (list.length < 4) list.push(row.itemKey)
    m.set(rid, list)
  }
  return m
}

/** `auction.id` in bazaar list queries — rarity join uses `rarity_catalog.holder_count`. */
export function sqlMinRareAchievementsCount(
  auctionRowIdRef: typeof auction.id,
  totalCharacters: number,
  maxPopulationPct: number,
  minCount: number,
): SQL {
  const denom = Math.max(totalCharacters, 1)
  return sql`(
    SELECT COUNT(*)::int
    FROM compendium_achievements ca
    INNER JOIN rarity_catalog rc ON rc.slug = ca.achievement_id AND rc.metric = 'achievement'
    WHERE ca.owner_kind = ${compendiumOwner.auction}::compendium_owner_kind
      AND ca.owner_id = ${auctionRowIdRef}
      AND (100.0 * rc.holder_count::float / ${denom}::float) <= ${maxPopulationPct}
  ) >= ${minCount}`
}

export function sqlMinRareMountsCount(
  auctionRowIdRef: typeof auction.id,
  totalCharacters: number,
  maxPopulationPct: number,
  minCount: number,
): SQL {
  const denom = Math.max(totalCharacters, 1)
  return sql`(
    SELECT COUNT(*)::int
    FROM auction_mounts m
    INNER JOIN rarity_catalog rc ON rc.slug = m.mount_id AND rc.metric = 'mount'
    WHERE m.auction_row_id = ${auctionRowIdRef}
      AND (100.0 * rc.holder_count::float / ${denom}::float) <= ${maxPopulationPct}
  ) >= ${minCount}`
}

/**
 * Trade outfits whose combined tier-0 rarity is at or below {@link maxPopulationPct} (see wiki + `rarity_catalog`).
 */
export function sqlMinRareTradeOutfitsCount(
  auctionRowIdRef: typeof auction.id,
  minCount: number,
  pairs: { maleId: string | null; femaleId: string | null }[],
): SQL {
  if (pairs.length === 0) {
    return sql`(0 >= ${minCount})`
  }
  const valueRows = pairs.map((p) => {
    const a = p.maleId === null ? sql`NULL::text` : sql`${p.maleId}`
    const b = p.femaleId === null ? sql`NULL::text` : sql`${p.femaleId}`
    return sql`(${a}, ${b})`
  })
  const valuesJoined = sql.join(valueRows, sql`, `)
  return sql`(
    SELECT COUNT(*)::int
    FROM (
      SELECT 1
      FROM (VALUES ${valuesJoined}) AS r(male_id, female_id)
      WHERE EXISTS (
        SELECT 1 FROM auction_outfits o
        WHERE o.auction_row_id = ${auctionRowIdRef}
        AND (
          (r.male_id IS NOT NULL AND o.look_type_id = r.male_id)
          OR (r.female_id IS NOT NULL AND o.look_type_id = r.female_id)
        )
      )
    ) t
  ) >= ${minCount}`
}
