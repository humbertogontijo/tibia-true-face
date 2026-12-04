import {
  type RarityCatalogMetric,
  type RarityCatalogPctMetric,
  BAZAAR_CATALOG_RARITY,
  RARITY_CURATED_DOMAINS,
  bazaarCatalogDiscreteRarityFromPopulationPct,
  bazaarMountRaritySlug,
  expandCommaSeparatedMountClientIds,
  outfitRarityUnionDbPairsForCatalogSlug,
  wikiTradeOutfitRarityCatalogStorageSlugs,
} from '@tibia-true-face/shared'
import { getPublicWikiCatalog, wikiItemNamesByClientId } from '@tibia-true-face/tibia-wiki'
import { and, count, eq, inArray, sql } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { unionAll } from 'drizzle-orm/pg-core'
import {
  auctionItems,
  auctionMounts,
  auctionQuests,
  auction,
  characters,
  compendiumAchievements,
  compendiumBestiary,
  compendiumBosstiary,
  compendiumOwner,
  rarityCatalog,
} from './schema'
import * as schema from './schema'

export type Db = PostgresJsDatabase<typeof schema>

export type { RarityCatalogMetric, RarityCatalogPctMetric } from '@tibia-true-face/shared'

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
      SELECT ca.achievement_id AS slug, ca.owner_id AS cid
      FROM compendium_achievements ca
      WHERE ca.owner_kind = ${compendiumOwner.character}::compendium_owner_kind
      AND ${sqlWhereSlugIn(sql`ca.achievement_id`, slugs)}
      UNION ALL
      SELECT ca.achievement_id AS slug, c.id AS cid
      FROM compendium_achievements ca
      INNER JOIN auction a ON a.id = ca.owner_id
      INNER JOIN characters c ON c.name = a.character_name
      WHERE ca.owner_kind = ${compendiumOwner.auction}::compendium_owner_kind
      AND ${sqlWhereSlugIn(sql`ca.achievement_id`, slugs)}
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
      INNER JOIN auction a ON a.id = cb.owner_id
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
      INNER JOIN auction a ON a.id = cb.owner_id
      INNER JOIN characters c ON c.name = a.character_name
      WHERE cb.owner_kind = ${compendiumOwner.auction}::compendium_owner_kind
      AND ${sqlWhereSlugIn(sql`cb.slug`, slugs)}
    ) u
    GROUP BY u.slug
  `)
  return holderMapFromRows(rowsFromExecute(res))
}

/** Distinct characters per trade-item client id (`auction_items.item_key`; matches `rarity_catalog` `item` metric). */
export async function liveItemHolderCountsBySlug(
  db: Db,
  itemKeys: string[],
): Promise<Map<string, number>> {
  if (itemKeys.length === 0) return new Map()
  const res = await db.execute(sql`
    SELECT ai.item_key::text AS slug, COUNT(DISTINCT c.id)::int AS n
    FROM auction_items ai
    INNER JOIN auction a ON a.id = ai.auction_row_id
    INNER JOIN characters c ON c.name = a.character_name
    WHERE ${sqlWhereSlugIn(sql`ai.item_key`, itemKeys)}
    GROUP BY ai.item_key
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
    INNER JOIN auction a ON a.id = q.auction_row_id
    INNER JOIN characters c ON c.name = a.character_name
    WHERE ${sqlWhereSlugIn(sql`q.quest_key`, questKeys)}
    GROUP BY q.quest_key
  `)
  return holderMapFromRows(rowsFromExecute(res))
}

/**
 * Outfit `rarity_catalog` slugs: filter tiers `id|id:tier` (**at-least** addon semantics) plus exact
 * `primary:0` only (base look). `primary:1` / `primary:2` are omitted — same holders as `filterLookKey:1` / `:2`.
 * Legacy `primary.e.raw` still expands via {@link outfitRarityUnionDbPairsForCatalogSlug}.
 */
export async function liveOutfitHolderCountsBySlug(
  db: Db,
  outfitKeys: string[],
): Promise<Map<string, number>> {
  if (outfitKeys.length === 0) return new Map()

  const wikiOutfits = getPublicWikiCatalog().outfits
  const out = new Map<string, number>()

  for (const slug of outfitKeys) {
    const pairs = outfitRarityUnionDbPairsForCatalogSlug(slug, wikiOutfits)
    if (pairs.length === 0) {
      out.set(slug, 0)
      continue
    }
    const res = await db.execute(sql`
      SELECT COUNT(DISTINCT c.id)::int AS n
      FROM auction_outfits o
      INNER JOIN auction a ON a.id = o.auction_row_id
      INNER JOIN characters c ON c.name = a.character_name
      WHERE (o.look_type_id, o.type) IN (${sql.join(
        pairs.map((p) => sql`(${p.lookTypeId}, ${p.type})`),
        sql`, `,
      )})
    `)
    out.set(slug, firstScalarIntFromExecute(res))
  }
  return out
}

function firstScalarIntFromExecute(res: unknown): number {
  let list: unknown[] = []
  if (
    res &&
    typeof res === 'object' &&
    'rows' in res &&
    Array.isArray((res as { rows: unknown[] }).rows)
  ) {
    list = (res as { rows: unknown[] }).rows
  } else if (Array.isArray(res)) {
    list = res
  } else if (res && typeof res === 'object' && Symbol.iterator in Object(res)) {
    list = [...(res as Iterable<unknown>)]
  }
  if (list.length === 0) return 0
  const row = list[0]
  if (!row || typeof row !== 'object') return 0
  const r = row as Record<string, unknown>
  const rawN = r.n ?? r.count
  const n =
    typeof rawN === 'bigint'
      ? Number(rawN)
      : typeof rawN === 'number'
        ? rawN
        : Number(rawN ?? 0)
  return Number.isFinite(n) ? n : 0
}

/** Regular mounts only (same scope as `rebuildRarityCatalog` mount metric). */
export async function liveMountHolderCountsBySlug(
  db: Db,
  mountSlugs: string[],
): Promise<Map<string, number>> {
  if (mountSlugs.length === 0) return new Map()
  const out = new Map<string, number>()
  for (const slug of mountSlugs) {
    const ids = expandCommaSeparatedMountClientIds([slug])
    if (ids.length === 0) continue
    const res = await db.execute(sql`
      SELECT COUNT(DISTINCT c.id)::int AS n
      FROM auction_mounts m
      INNER JOIN auction a ON a.id = m.auction_row_id
      INNER JOIN characters c ON c.name = a.character_name
      WHERE ${sqlWhereSlugIn(sql`m.mount_id`, ids)}
    `)
    out.set(slug, firstScalarIntFromExecute(res))
  }
  return out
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
    case 'outfit':
      return liveOutfitHolderCountsBySlug(db, slugs)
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
  const { getBazaarDataPopulationN } = await import('./bazaarDataImport')
  const remotePop = await getBazaarDataPopulationN(db)
  const [totRow] = await db.select({ n: count() }).from(characters)
  const localCharacters = Number(totRow?.n ?? 0)
  // Prefer the open bazaar-data corpus size when stats were imported from GitHub.
  const totalCharacters = remotePop ?? localCharacters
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
    outfit: emptyMetricRecord(),
    mount: emptyMetricRecord(),
  }

  for (const r of rows) {
    const m = r.metric as RarityCatalogMetric
    if (!(m in byMetric)) continue
    byMetric[m][r.slug] = (100 * Number(r.holderCount)) / denom
  }

  return { totalCharacters, byMetric }
}

export type RarityCatalogBandCounts = {
  mythic: number
  rare: number
  uncommon: number
  wider: number
}

export type RarityCatalogMetricStats = {
  entries: number
  bands: RarityCatalogBandCounts
}

/** Aggregate row counts and bazaar-catalog population-% band histogram per metric (for statistics UI). */
export type RarityCatalogStats = {
  totalCharacters: number
  totalEntries: number
  byMetric: Record<RarityCatalogMetric, RarityCatalogMetricStats>
}

function rarityStatsRowsFromExecute(res: unknown): {
  metric: string
  entries: number
  mythic: number
  rare: number
  uncommon: number
  wider: number
}[] {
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
  const out: {
    metric: string
    entries: number
    mythic: number
    rare: number
    uncommon: number
    wider: number
  }[] = []
  for (const row of list) {
    if (!row || typeof row !== 'object') continue
    const r = row as Record<string, unknown>
    const metric = String(r.metric ?? '')
    const num = (k: string) => {
      const v = r[k]
      if (typeof v === 'bigint') return Number(v)
      if (typeof v === 'number') return v
      return Number(v ?? 0)
    }
    if (!metric) continue
    out.push({
      metric,
      entries: num('entries'),
      mythic: num('mythic'),
      rare: num('rare'),
      uncommon: num('uncommon'),
      wider: num('wider'),
    })
  }
  return out
}

/**
 * Snapshot of `rarity_catalog`: per-metric slug counts and how those slugs split by
 * {@link BAZAAR_CATALOG_RARITY} bands (same `pct` rule as `getRarityPopulationSnapshot`).
 */
export async function getRarityCatalogStats(db: Db): Promise<RarityCatalogStats> {
  const [totRow] = await db.select({ n: count() }).from(characters)
  const totalCharacters = Number(totRow?.n ?? 0)
  const denom = totalCharacters > 0 ? totalCharacters : 1

  const m0 = BAZAAR_CATALOG_RARITY.mythicMaxPopulationPct
  const m1 = BAZAAR_CATALOG_RARITY.rareMaxPopulationPct
  const m2 = BAZAAR_CATALOG_RARITY.uncommonMaxPopulationPct

  const res = await db.execute(sql`
    WITH denom AS (SELECT ${denom}::numeric AS n)
    SELECT
      rc.metric::text AS metric,
      count(*)::int AS entries,
      count(*) FILTER (
        WHERE (100.0 * rc.holder_count / (SELECT n FROM denom)) <= ${m0}
      )::int AS mythic,
      count(*) FILTER (
        WHERE (100.0 * rc.holder_count / (SELECT n FROM denom)) > ${m0}
          AND (100.0 * rc.holder_count / (SELECT n FROM denom)) <= ${m1}
      )::int AS rare,
      count(*) FILTER (
        WHERE (100.0 * rc.holder_count / (SELECT n FROM denom)) > ${m1}
          AND (100.0 * rc.holder_count / (SELECT n FROM denom)) <= ${m2}
      )::int AS uncommon,
      count(*) FILTER (
        WHERE (100.0 * rc.holder_count / (SELECT n FROM denom)) > ${m2}
      )::int AS wider
    FROM rarity_catalog rc
    GROUP BY rc.metric
  `)

  const emptyBands = (): RarityCatalogBandCounts => ({
    mythic: 0,
    rare: 0,
    uncommon: 0,
    wider: 0,
  })

  const byMetric = Object.create(null) as Record<RarityCatalogMetric, RarityCatalogMetricStats>
  for (const m of RARITY_CURATED_DOMAINS) {
    byMetric[m] = { entries: 0, bands: emptyBands() }
  }

  let totalEntries = 0
  for (const row of rarityStatsRowsFromExecute(res)) {
    const m = row.metric as RarityCatalogMetric
    if (!(m in byMetric)) continue
    totalEntries += row.entries
    byMetric[m] = {
      entries: row.entries,
      bands: {
        mythic: row.mythic,
        rare: row.rare,
        uncommon: row.uncommon,
        wider: row.wider,
      },
    }
  }

  return { totalCharacters, totalEntries, byMetric }
}

export type RarityCatalogItemRow = {
  slug: string
  populationPct: number
  band: ReturnType<typeof bazaarCatalogDiscreteRarityFromPopulationPct>
  /** TibiaWiki display name when resolved (item metric). */
  name?: string
}

/** Every `rarity_catalog` row with global % and discrete bazaar band (rarest-first per metric). */
export type RarityCatalogItemsPayload = {
  totalCharacters: number
  byMetric: Record<RarityCatalogMetric, RarityCatalogItemRow[]>
}

export async function getRarityCatalogItems(db: Db): Promise<RarityCatalogItemsPayload> {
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

  const byMetric = Object.create(null) as Record<RarityCatalogMetric, RarityCatalogItemRow[]>
  for (const m of RARITY_CURATED_DOMAINS) {
    byMetric[m] = []
  }

  for (const r of rows) {
    const m = r.metric as RarityCatalogMetric
    if (!(m in byMetric)) continue
    const populationPct = (100 * Number(r.holderCount)) / denom
    byMetric[m].push({
      slug: r.slug,
      populationPct,
      band: bazaarCatalogDiscreteRarityFromPopulationPct(populationPct),
    })
  }

  for (const m of RARITY_CURATED_DOMAINS) {
    byMetric[m].sort((a, b) => a.populationPct - b.populationPct || a.slug.localeCompare(b.slug))
  }

  const itemRows = byMetric.item
  if (itemRows.length > 0) {
    const names = wikiItemNamesByClientId(itemRows.map((r) => r.slug))
    for (const row of itemRows) {
      const name = names[row.slug]
      if (name) row.name = name
    }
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
          slug: compendiumAchievements.achievementId,
          cid: compendiumAchievements.ownerId,
        })
        .from(compendiumAchievements)
        .where(eq(compendiumAchievements.ownerKind, compendiumOwner.character)),
      q
        .select({
          slug: compendiumAchievements.achievementId,
          cid: characters.id,
        })
        .from(compendiumAchievements)
        .innerJoin(auction, eq(compendiumAchievements.ownerId, auction.id))
        .innerJoin(characters, eq(characters.name, auction.characterName))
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
        .innerJoin(auction, eq(compendiumBestiary.ownerId, auction.id))
        .innerJoin(characters, eq(characters.name, auction.characterName))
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
        .innerJoin(auction, eq(compendiumBosstiary.ownerId, auction.id))
        .innerJoin(characters, eq(characters.name, auction.characterName))
        .where(eq(compendiumBosstiary.ownerKind, compendiumOwner.auction)),
    ).as('u')

    const mountSource = q
      .select({
        mountId: auctionMounts.mountId,
        cid: characters.id,
      })
      .from(auctionMounts)
      .innerJoin(auction, eq(auctionMounts.auctionRowId, auction.id))
      .innerJoin(characters, eq(characters.name, auction.characterName))
      .as('mu')

    await Promise.all([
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
            .innerJoin(auction, eq(auctionQuests.auctionRowId, auction.id))
            .innerJoin(characters, eq(characters.name, auction.characterName))
            .groupBy(auctionQuests.questKey),
        ),
        q.insert(rarityCatalog).select(
          q
            .select({
              metric: sql`'item'`.as('metric'),
              slug: auctionItems.itemKey,
              holderCount: sql`count(distinct ${characters.id})::int`.mapWith(Number).as('holderCount'),
            })
            .from(auctionItems)
            .innerJoin(auction, eq(auctionItems.auctionRowId, auction.id))
            .innerJoin(characters, eq(characters.name, auction.characterName))
            .groupBy(auctionItems.itemKey),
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
    ])

    const wiki = getPublicWikiCatalog()
    const outfitSlugs = wikiTradeOutfitRarityCatalogStorageSlugs(wiki.outfits)
    const expanded: { slug: string; lookTypeId: string; type: number }[] = []
    for (const slug of outfitSlugs) {
      const pairs = outfitRarityUnionDbPairsForCatalogSlug(slug, wiki.outfits)
      for (const pair of pairs) {
        expanded.push({ slug, ...pair })
      }
    }
    if (expanded.length > 0) {
      await (tx as Db).execute(sql`
        INSERT INTO rarity_catalog (metric, slug, holder_count)
        SELECT 'outfit', u.slug, COUNT(DISTINCT u.cid)::int
        FROM (
          SELECT e.slug, c.id AS cid
          FROM (
            VALUES ${sql.join(
              expanded.map(
                (r) =>
                  sql`(${r.slug}::text, ${r.lookTypeId}::text, ${r.type}::int)`,
              ),
              sql`, `,
            )}
          ) AS e(slug, look_type_id, typ)
          INNER JOIN auction_outfits o
            ON o.look_type_id = e.look_type_id AND o.type = e.typ
          INNER JOIN auction a ON a.id = o.auction_row_id
          INNER JOIN characters c ON c.name = a.character_name
        ) u
        GROUP BY u.slug
      `)
    }

    for (const m of wiki.mounts) {
      if (m.bought === true) continue
      if (m.mount_client_ids.length <= 1) continue
      const slug = bazaarMountRaritySlug(m)
      if (!slug) continue
      await (tx as Db).execute(sql`
        INSERT INTO rarity_catalog (metric, slug, holder_count)
        SELECT 'mount', ${slug}, COUNT(DISTINCT c.id)::int
        FROM auction_mounts am
        INNER JOIN auction a ON a.id = am.auction_row_id
        INNER JOIN characters c ON c.name = a.character_name
        WHERE am.mount_id IN (${sql.join(
          m.mount_client_ids.map((id) => sql`${id}`),
          sql`, `,
        )})
      `)
    }
  })
}
