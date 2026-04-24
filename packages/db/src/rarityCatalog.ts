import {
  type RarityCatalogMetric,
  type RarityCatalogPctMetric,
  auctionOutfitDbTypesForTierFilter,
  buildOutfitTierHolderMapFromAuctionRawCounts,
  splitRawOutfitHolderCountsBySex,
} from '@tibiagram/shared'
import { getPublicWikiCatalog } from '@tibiagram/tibia-wiki'
import { and, count, eq, inArray, sql } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { unionAll } from 'drizzle-orm/pg-core'
import {
  auctionFeaturedItems,
  auctionMounts,
  auctionOutfits,
  auctionQuests,
  auctions,
  characters,
  compendiumAchievements,
  compendiumBestiary,
  compendiumBosstiary,
  compendiumOwner,
  rarityCatalog,
} from './schema'
import * as schema from './schema'

export type Db = PostgresJsDatabase<typeof schema>

export type { RarityCatalogMetric, RarityCatalogPctMetric } from '@tibiagram/shared'

/** `WHERE col IN (...)` for slug filters that hit indexed columns. */
function sqlWhereSlugIn(column: ReturnType<typeof sql>, slugs: string[]) {
  return sql`${column} IN (${sql.join(
    slugs.map((s) => sql`${s}`),
    sql`, `,
  )})`
}

function rowsFromExecute(res: unknown): { slug: string; n: number }[] {
  let list: unknown[] = []
  if (
    res &&
    typeof res === 'object' &&
    'rows' in res &&
    Array.isArray((res as { rows: unknown }).rows)
  ) {
    list = (res as { rows: unknown[] }).rows
  } else if (Array.isArray(res)) {
    list = res
  } else if (res && typeof res === 'object' && Symbol.iterator in Object(res)) {
    list = [...(res as Iterable<unknown>)]
  }
  const out: { slug: string; n: number }[] = []
  for (const row of list) {
    if (!row || typeof row !== 'object') continue
    const r = row as Record<string, unknown>
    const slug = String(r.slug ?? '')
    const rawN = r.n ?? r.count
    const n =
      typeof rawN === 'bigint'
        ? Number(rawN)
        : typeof rawN === 'number'
          ? rawN
          : Number(rawN ?? 0)
    if (slug) out.push({ slug, n })
  }
  return out
}

function rowsFromExecuteRaw(res: unknown): { lookTypeId: string; type: number; n: number }[] {
  let list: unknown[] = []
  if (
    res &&
    typeof res === 'object' &&
    'rows' in res &&
    Array.isArray((res as { rows: unknown }).rows)
  ) {
    list = (res as { rows: unknown[] }).rows
  } else if (Array.isArray(res)) {
    list = res
  } else if (res && typeof res === 'object' && Symbol.iterator in Object(res)) {
    list = [...(res as Iterable<unknown>)]
  }
  const out: { lookTypeId: string; type: number; n: number }[] = []
  for (const row of list) {
    if (!row || typeof row !== 'object') continue
    const r = row as Record<string, unknown>
    const lookTypeId = String(r.look_type_id ?? '')
    const type = Number(r.typ ?? r.type ?? 0)
    const rawN = r.n ?? r.count
    const n =
      typeof rawN === 'bigint'
        ? Number(rawN)
        : typeof rawN === 'number'
          ? Number(rawN)
          : Number(rawN ?? 0)
    if (lookTypeId) out.push({ lookTypeId, type, n })
  }
  return out
}

function holderMapFromRows(rows: { slug: string; n: number }[]): Map<string, number> {
  const out = new Map<string, number>()
  for (const row of rows) {
    out.set(row.slug, Number(row.n))
  }
  return out
}

/** Distinct characters holding each slug (character rows ∪ auction-linked rows, deduped per slug). */
export async function liveAchievementHolderCountsBySlug(
  db: Db,
  slugs: string[],
): Promise<Map<string, number>> {
  if (slugs.length === 0) return new Map()
  const res = await db.execute(sql`
    SELECT u.slug::text AS slug, COUNT(DISTINCT u.cid)::int AS n
    FROM (
      SELECT ca.slug, ca.owner_id AS cid
      FROM compendium_achievements ca
      WHERE ca.owner_kind = ${compendiumOwner.character}::compendium_owner_kind
      AND ${sqlWhereSlugIn(sql`ca.slug`, slugs)}
      UNION ALL
      SELECT ca.slug, c.id AS cid
      FROM compendium_achievements ca
      INNER JOIN auctions a ON a.id = ca.owner_id
      INNER JOIN characters c ON c.name = a.character_name
      WHERE ca.owner_kind = ${compendiumOwner.auction}::compendium_owner_kind
      AND ${sqlWhereSlugIn(sql`ca.slug`, slugs)}
    ) u
    GROUP BY u.slug
  `)
  return holderMapFromRows(rowsFromExecute(res))
}

export async function liveBestiaryHolderCountsBySlug(
  db: Db,
  slugs: string[],
): Promise<Map<string, number>> {
  if (slugs.length === 0) return new Map()
  const res = await db.execute(sql`
    SELECT u.slug::text AS slug, COUNT(DISTINCT u.cid)::int AS n
    FROM (
      SELECT cb.slug, cb.owner_id AS cid
      FROM compendium_bestiary cb
      WHERE cb.owner_kind = ${compendiumOwner.character}::compendium_owner_kind
      AND ${sqlWhereSlugIn(sql`cb.slug`, slugs)}
      UNION ALL
      SELECT cb.slug, c.id AS cid
      FROM compendium_bestiary cb
      INNER JOIN auctions a ON a.id = cb.owner_id
      INNER JOIN characters c ON c.name = a.character_name
      WHERE cb.owner_kind = ${compendiumOwner.auction}::compendium_owner_kind
      AND ${sqlWhereSlugIn(sql`cb.slug`, slugs)}
    ) u
    GROUP BY u.slug
  `)
  return holderMapFromRows(rowsFromExecute(res))
}

export async function liveBosstiaryHolderCountsBySlug(
  db: Db,
  slugs: string[],
): Promise<Map<string, number>> {
  if (slugs.length === 0) return new Map()
  const res = await db.execute(sql`
    SELECT u.slug::text AS slug, COUNT(DISTINCT u.cid)::int AS n
    FROM (
      SELECT cb.slug, cb.owner_id AS cid
      FROM compendium_bosstiary cb
      WHERE cb.owner_kind = ${compendiumOwner.character}::compendium_owner_kind
      AND ${sqlWhereSlugIn(sql`cb.slug`, slugs)}
      UNION ALL
      SELECT cb.slug, c.id AS cid
      FROM compendium_bosstiary cb
      INNER JOIN auctions a ON a.id = cb.owner_id
      INNER JOIN characters c ON c.name = a.character_name
      WHERE cb.owner_kind = ${compendiumOwner.auction}::compendium_owner_kind
      AND ${sqlWhereSlugIn(sql`cb.slug`, slugs)}
    ) u
    GROUP BY u.slug
  `)
  return holderMapFromRows(rowsFromExecute(res))
}

/** Distinct characters per trade-item client id (`auction_featured_items.item_key`; matches `rarity_catalog` `item` metric). */
export async function liveItemHolderCountsBySlug(
  db: Db,
  itemKeys: string[],
): Promise<Map<string, number>> {
  if (itemKeys.length === 0) return new Map()
  const res = await db.execute(sql`
    SELECT fi.item_key::text AS slug, COUNT(DISTINCT c.id)::int AS n
    FROM auction_featured_items fi
    INNER JOIN auctions a ON a.id = fi.auction_row_id
    INNER JOIN characters c ON c.name = a.character_name
    WHERE ${sqlWhereSlugIn(sql`fi.item_key`, itemKeys)}
    GROUP BY fi.item_key
  `)
  return holderMapFromRows(rowsFromExecute(res))
}

export async function liveQuestHolderCountsBySlug(
  db: Db,
  questKeys: string[],
): Promise<Map<string, number>> {
  if (questKeys.length === 0) return new Map()
  const res = await db.execute(sql`
    SELECT q.quest_key::text AS slug, COUNT(DISTINCT c.id)::int AS n
    FROM auction_quests q
    INNER JOIN auctions a ON a.id = q.auction_row_id
    INNER JOIN characters c ON c.name = a.character_name
    WHERE ${sqlWhereSlugIn(sql`q.quest_key`, questKeys)}
    GROUP BY q.quest_key
  `)
  return holderMapFromRows(rowsFromExecute(res))
}

/**
 * `look_type_id:tier` filter slugs — tier matches Tibia addon rules (tier 0 = any state 0–3; type 3
 * counts for tier 1 and 2).
 */
export async function liveOutfitSexHolderCountsBySlug(
  db: Db,
  outfitKeys: string[],
): Promise<Map<string, number>> {
  if (outfitKeys.length === 0) return new Map()

  const pairList: { lookTypeId: string; type: number }[] = []
  const seenPair = new Set<string>()
  for (const k of outfitKeys) {
    const lastColon = k.lastIndexOf(':')
    const lookTypeId = k.slice(0, lastColon)
    const tier = Number(k.slice(lastColon + 1))
    for (const t of auctionOutfitDbTypesForTierFilter(tier)) {
      const pk = `${lookTypeId}\0${t}`
      if (seenPair.has(pk)) continue
      seenPair.add(pk)
      pairList.push({ lookTypeId, type: t })
    }
  }

  const res = await db.execute(sql`
    SELECT o.look_type_id::text AS look_type_id, o.type::int AS typ, COUNT(DISTINCT c.id)::int AS n
    FROM auction_outfits o
    INNER JOIN auctions a ON a.id = o.auction_row_id
    INNER JOIN characters c ON c.name = a.character_name
    WHERE (o.look_type_id, o.type) IN (${sql.join(
      pairList.map((p) => sql`(${p.lookTypeId}, ${p.type})`),
      sql`, `,
    )})
    GROUP BY o.look_type_id, o.type
  `)

  const rawMap = new Map<string, number>()
  for (const row of rowsFromExecuteRaw(res)) {
    rawMap.set(`${row.lookTypeId}:${row.type}`, row.n)
  }

  const out = new Map<string, number>()
  for (const slug of outfitKeys) {
    const lastColon = slug.lastIndexOf(':')
    const lookTypeId = slug.slice(0, lastColon)
    const tier = Number(slug.slice(lastColon + 1))
    let n = 0
    for (const t of auctionOutfitDbTypesForTierFilter(tier)) {
      n += rawMap.get(`${lookTypeId}:${t}`) ?? 0
    }
    out.set(slug, n)
  }
  return out
}

/** Regular mounts only (same scope as `rebuildRarityCatalog` mount metric). */
export async function liveMountHolderCountsBySlug(
  db: Db,
  mountIds: string[],
): Promise<Map<string, number>> {
  if (mountIds.length === 0) return new Map()
  const res = await db.execute(sql`
    SELECT m.mount_id::text AS slug, COUNT(DISTINCT c.id)::int AS n
    FROM auction_mounts m
    INNER JOIN auctions a ON a.id = m.auction_row_id
    INNER JOIN characters c ON c.name = a.character_name
    WHERE ${sqlWhereSlugIn(sql`m.mount_id`, mountIds)}
    GROUP BY m.mount_id
  `)
  return holderMapFromRows(rowsFromExecute(res))
}

/** Population % (0–100, fractional) per slug; no rounding — format in UI. */
function toPctMap(
  holderBySlug: Map<string, number>,
  slugs: string[],
  totalCharacters: number,
): Map<string, number> {
  const out = new Map<string, number>()
  const denom = totalCharacters
  for (const slug of slugs) {
    const n = holderBySlug.get(slug) ?? 0
    out.set(slug, denom > 0 ? (100 * n) / denom : 0)
  }
  return out
}

async function liveHolderCountsForPctMetric(
  db: Db,
  metric: RarityCatalogPctMetric,
  slugs: string[],
): Promise<Map<string, number>> {
  switch (metric) {
    case 'achievement':
      return liveAchievementHolderCountsBySlug(db, slugs)
    case 'bestiary':
      return liveBestiaryHolderCountsBySlug(db, slugs)
    case 'bosstiary':
      return liveBosstiaryHolderCountsBySlug(db, slugs)
    case 'item':
      return liveItemHolderCountsBySlug(db, slugs)
    case 'quest':
      return liveQuestHolderCountsBySlug(db, slugs)
    case 'outfit_male':
    case 'outfit_female':
      return liveOutfitSexHolderCountsBySlug(db, slugs)
    case 'mount':
      return liveMountHolderCountsBySlug(db, slugs)
    default: {
      const _x: never = metric
      return _x
    }
  }
}

/**
 * Population % per slug for compare UI. Uses `rarity_catalog` when present and
 * runs indexed live queries only for slugs missing from the snapshot (e.g. new content).
 */
export async function getRarityCatalogPctsForMetric(
  db: Db,
  metric: RarityCatalogPctMetric,
  slugs: string[],
  totalCharacters: number,
): Promise<Map<string, number>> {
  if (slugs.length === 0 || totalCharacters === 0) return new Map()

  const statRows = await db
    .select({
      slug: rarityCatalog.slug,
      holderCount: rarityCatalog.holderCount,
    })
    .from(rarityCatalog)
    .where(and(eq(rarityCatalog.metric, metric), inArray(rarityCatalog.slug, slugs)))

  const holders = new Map<string, number>()
  for (const r of statRows) {
    holders.set(r.slug, r.holderCount)
  }

  const missing = slugs.filter((s) => !holders.has(s))
  if (missing.length > 0) {
    const live = await liveHolderCountsForPctMetric(db, metric, missing)
    for (const [k, v] of live) {
      holders.set(k, v)
    }
  }

  return toPctMap(holders, slugs, totalCharacters)
}

/** Full `rarity_catalog` snapshot as population % (0–100) per slug, for client-side tinting. */
export type RarityPopulationSnapshot = {
  totalCharacters: number
  byMetric: Record<RarityCatalogMetric, Record<string, number>>
}

function emptyMetricRecord(): Record<string, number> {
  return Object.create(null) as Record<string, number>
}

/**
 * Loads every row from `rarity_catalog` and converts holder counts to population % using
 * current `characters` count. Intended for a cached public API consumed once per web session.
 *
 * Each slug is independent: `100 * holderCount / totalCharacters`. The number of catalog rows
 * in a metric does not rescale or weight these percentages.
 */
export async function getRarityPopulationSnapshot(db: Db): Promise<RarityPopulationSnapshot> {
  const [totRow] = await db.select({ n: count() }).from(characters)
  const totalCharacters = Number(totRow?.n ?? 0)
  const denom = totalCharacters > 0 ? totalCharacters : 1

  const rows = await db
    .select({
      metric: rarityCatalog.metric,
      slug: rarityCatalog.slug,
      holderCount: rarityCatalog.holderCount,
    })
    .from(rarityCatalog)

  const byMetric: RarityPopulationSnapshot['byMetric'] = {
    achievement: emptyMetricRecord(),
    bestiary: emptyMetricRecord(),
    bosstiary: emptyMetricRecord(),
    quest: emptyMetricRecord(),
    item: emptyMetricRecord(),
    outfit_male: emptyMetricRecord(),
    outfit_female: emptyMetricRecord(),
    mount: emptyMetricRecord(),
  }

  for (const r of rows) {
    const m = r.metric as RarityCatalogMetric
    if (!(m in byMetric)) continue
    byMetric[m][r.slug] = (100 * Number(r.holderCount)) / denom
  }

  return { totalCharacters, byMetric }
}

/** Client shape used inside `transaction` (same query API as {@link Db}). */
type RarityCatalogRebuildTx = {
  delete: Db['delete']
  insert: Db['insert']
  select: Db['select']
}

/**
 * Rebuild `rarity_catalog` from base tables (heavy; run via worker or manual script).
 * Clears the table, then runs seven `INSERT … SELECT` statements **in parallel** inside one transaction
 * so PostgreSQL can plan/execute them concurrently where the driver allows.
 */
export async function rebuildRarityCatalog(db: Db): Promise<void> {
  await db.transaction(async (tx) => {
    const q = tx as RarityCatalogRebuildTx

    await q.delete(rarityCatalog).where(sql`true`)

    const achievementUnion = unionAll(
      q
        .select({
          slug: compendiumAchievements.slug,
          cid: compendiumAchievements.ownerId,
        })
        .from(compendiumAchievements)
        .where(eq(compendiumAchievements.ownerKind, compendiumOwner.character)),
      q
        .select({
          slug: compendiumAchievements.slug,
          cid: characters.id,
        })
        .from(compendiumAchievements)
        .innerJoin(auctions, eq(compendiumAchievements.ownerId, auctions.id))
        .innerJoin(characters, eq(characters.name, auctions.characterName))
        .where(eq(compendiumAchievements.ownerKind, compendiumOwner.auction)),
    ).as('u')

    const bestiaryUnion = unionAll(
      q
        .select({
          slug: compendiumBestiary.slug,
          cid: compendiumBestiary.ownerId,
        })
        .from(compendiumBestiary)
        .where(eq(compendiumBestiary.ownerKind, compendiumOwner.character)),
      q
        .select({
          slug: compendiumBestiary.slug,
          cid: characters.id,
        })
        .from(compendiumBestiary)
        .innerJoin(auctions, eq(compendiumBestiary.ownerId, auctions.id))
        .innerJoin(characters, eq(characters.name, auctions.characterName))
        .where(eq(compendiumBestiary.ownerKind, compendiumOwner.auction)),
    ).as('u')

    const bosstiaryUnion = unionAll(
      q
        .select({
          slug: compendiumBosstiary.slug,
          cid: compendiumBosstiary.ownerId,
        })
        .from(compendiumBosstiary)
        .where(eq(compendiumBosstiary.ownerKind, compendiumOwner.character)),
      q
        .select({
          slug: compendiumBosstiary.slug,
          cid: characters.id,
        })
        .from(compendiumBosstiary)
        .innerJoin(auctions, eq(compendiumBosstiary.ownerId, auctions.id))
        .innerJoin(characters, eq(characters.name, auctions.characterName))
        .where(eq(compendiumBosstiary.ownerKind, compendiumOwner.auction)),
    ).as('u')

    const mountSource = q
      .select({
        mountId: auctionMounts.mountId,
        cid: characters.id,
      })
      .from(auctionMounts)
      .innerJoin(auctions, eq(auctionMounts.auctionRowId, auctions.id))
      .innerJoin(characters, eq(characters.name, auctions.characterName))
      .as('mu')

    const [, outfitGrouped] = await Promise.all([
      Promise.all([
        q.insert(rarityCatalog).select(
          q
            .select({
              metric: sql`'achievement'`.as('metric'),
              slug: achievementUnion.slug,
              holderCount: sql`count(distinct ${achievementUnion.cid})::int`
                .mapWith(Number)
                .as('holderCount'),
            })
            .from(achievementUnion)
            .groupBy(achievementUnion.slug),
        ),
        q.insert(rarityCatalog).select(
          q
            .select({
              metric: sql`'bestiary'`.as('metric'),
              slug: bestiaryUnion.slug,
              holderCount: sql`count(distinct ${bestiaryUnion.cid})::int`
                .mapWith(Number)
                .as('holderCount'),
            })
            .from(bestiaryUnion)
            .groupBy(bestiaryUnion.slug),
        ),
        q.insert(rarityCatalog).select(
          q
            .select({
              metric: sql`'bosstiary'`.as('metric'),
              slug: bosstiaryUnion.slug,
              holderCount: sql`count(distinct ${bosstiaryUnion.cid})::int`
                .mapWith(Number)
                .as('holderCount'),
            })
            .from(bosstiaryUnion)
            .groupBy(bosstiaryUnion.slug),
        ),
        q.insert(rarityCatalog).select(
          q
            .select({
              metric: sql`'quest'`.as('metric'),
              slug: auctionQuests.questKey,
              holderCount: sql`count(distinct ${characters.id})::int`.mapWith(Number).as('holderCount'),
            })
            .from(auctionQuests)
            .innerJoin(auctions, eq(auctionQuests.auctionRowId, auctions.id))
            .innerJoin(characters, eq(characters.name, auctions.characterName))
            .groupBy(auctionQuests.questKey),
        ),
        q.insert(rarityCatalog).select(
          q
            .select({
              metric: sql`'item'`.as('metric'),
              slug: auctionFeaturedItems.itemKey,
              holderCount: sql`count(distinct ${characters.id})::int`.mapWith(Number).as('holderCount'),
            })
            .from(auctionFeaturedItems)
            .innerJoin(auctions, eq(auctionFeaturedItems.auctionRowId, auctions.id))
            .innerJoin(characters, eq(characters.name, auctions.characterName))
            .groupBy(auctionFeaturedItems.itemKey),
        ),
        q.insert(rarityCatalog).select(
          q
            .select({
              metric: sql`'mount'`.as('metric'),
              slug: mountSource.mountId,
              holderCount: sql`count(distinct ${mountSource.cid})::int`.mapWith(Number).as('holderCount'),
            })
            .from(mountSource)
            .groupBy(mountSource.mountId),
        ),
      ]),
      q
        .select({
          lookTypeId: auctionOutfits.lookTypeId,
          type: auctionOutfits.type,
          holderCount: sql`count(distinct ${characters.id})::int`.mapWith(Number).as('holderCount'),
        })
        .from(auctionOutfits)
        .innerJoin(auctions, eq(auctionOutfits.auctionRowId, auctions.id))
        .innerJoin(characters, eq(characters.name, auctions.characterName))
        .groupBy(auctionOutfits.lookTypeId, auctionOutfits.type),
    ])

    const rawOutfitMap = new Map<string, number>()
    for (const row of outfitGrouped) {
      rawOutfitMap.set(`${row.lookTypeId}:${row.type}`, row.holderCount)
    }

    const wiki = getPublicWikiCatalog()
    const tierHolderMap = buildOutfitTierHolderMapFromAuctionRawCounts(rawOutfitMap)
    const { male: maleOutfits, female: femaleOutfits } = splitRawOutfitHolderCountsBySex(
      tierHolderMap,
      wiki.outfits,
    )

    if (maleOutfits.size > 0) {
      await q.insert(rarityCatalog).values(
        [...maleOutfits.entries()].map(([slug, holderCount]) => ({
          metric: 'outfit_male' as const,
          slug,
          holderCount,
        })),
      )
    }
    if (femaleOutfits.size > 0) {
      await q.insert(rarityCatalog).values(
        [...femaleOutfits.entries()].map(([slug, holderCount]) => ({
          metric: 'outfit_female' as const,
          slug,
          holderCount,
        })),
      )
    }
  })
}
