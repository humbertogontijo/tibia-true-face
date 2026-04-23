import { Hono } from 'hono'
import { z } from 'zod'
import {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  gte,
  ilike,
  inArray,
  isNotNull,
  isNull,
  lte,
  or,
  sql,
  type SQL,
} from 'drizzle-orm'
import {
  auctionAchievements,
  auctionBestiary,
  auctionBosstiary,
  auctions,
  auctionMounts,
  auctionOutfits,
  auctionStoreItems,
  auctionStoreMounts,
  auctionStoreOutfits,
  characters,
} from '@tibiagram/db/schema'
import {
  auctionOutfitDbTypesForTierFilter,
  BAZAAR_AUCTION_SCOPE_VALUES,
  BAZAAR_AUCTION_SORT_VALUES,
  bazaarVocationDbValues,
  isBazaarSkillFilterKey,
  isBazaarVocationSlug,
  parseBazaarKeyFilterList,
  parseBazaarSlugFilterList,
  type BazaarSkillFilterKey,
} from '@tibiagram/shared'
import { getRarityCatalogPctsForMetric, getRarityPopulationSnapshot } from '@tibiagram/db'
import { db } from '../lib/db'
import { firstInvalidFiniteOptional } from '../lib/finite-query'
import { sqlLikeFragment } from '../lib/sql-strings'

const bazaarScopeQuery = z.enum(
  [...BAZAAR_AUCTION_SCOPE_VALUES] as [string, ...string[]],
)
const bazaarSortQuery = z.enum(
  [...BAZAAR_AUCTION_SORT_VALUES] as [string, ...string[]],
)

export const bazaarRoutes = new Hono()

function bazaarSkillValueExpr(key: BazaarSkillFilterKey): SQL {
  const j = auctions.skills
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

function combineAnd(conditions: SQL[]): SQL | undefined {
  if (conditions.length === 0) return undefined
  if (conditions.length === 1) return conditions[0]
  return and(...(conditions as [SQL, ...SQL[]]))
}

/**
 * Outfit filter keys: `look_type_id:tier` or `id|id:tier` when male/female differ (tier 0–3).
 * Tier matches Tibia addon semantics: type 3 counts for tiers 1–3; types 1–3 imply base, so tier 0
 * matches any addon state (DB types 0–3).
 */
function parseOutfitFilterKey(key: string): { lookTypeIds: string[]; tier: number } | null {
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

type Listing = typeof auctions.$inferSelect
type Char = typeof characters.$inferSelect

type CatalogCounts = {
  outfitCount: number
  storeOutfitCount: number
  mountCount: number
  storeMountCount: number
  storeLineCount: number
}

function serializeBazaarListCharacter(
  listing: Listing,
  c: Char | null,
  counts: CatalogCounts,
  itemPopulationPctByKey?: Map<string, number>,
  questPopulationPctByKey?: Map<string, number>,
) {
  const rawIcons = listing.items ?? []
  const featuredItems = Array.isArray(rawIcons)
    ? rawIcons
        .filter((s): s is string => typeof s === 'string' && s.trim() !== '')
        .slice(0, 4)
    : []
  const featuredItemPopulationPcts = itemPopulationPctByKey
    ? featuredItems.map((key) => itemPopulationPctByKey.get(key) ?? null)
    : undefined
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
    transfer: listing.transfer,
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
    ...(featuredItemPopulationPcts != null ? { featuredItemPopulationPcts } : {}),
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
  }
}

async function catalogCountsByAuctionRowIds(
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

/** Full population % snapshot for web clients (tinting filters, cards, character views). */
bazaarRoutes.get('/bazaar/rarity-snapshot', async (c) => {
  const snap = await getRarityPopulationSnapshot(db)
  c.header('Cache-Control', 'public, max-age=60, s-maxage=120, stale-while-revalidate=300')
  return c.json(snap)
})

bazaarRoutes.get('/bazaar/auctions', async (c) => {
  const scopeParsed = bazaarScopeQuery.safeParse(c.req.query('scope') ?? 'all')
  if (!scopeParsed.success) return c.json({ error: 'invalid_scope' }, 400)
  const sortParsed = bazaarSortQuery.safeParse(c.req.query('sort') ?? 'auction_end_asc')
  if (!sortParsed.success) return c.json({ error: 'invalid_sort' }, 400)
  const scope = scopeParsed.data
  const sort = sortParsed.data
  /** Default high enough for full bazaar UIs; cap protects accidental huge queries. */
  const limit = Math.min(5000, Math.max(1, Number(c.req.query('limit')) || 2000))
  const offsetRaw = Number(c.req.query('offset'))
  const offset = Number.isFinite(offsetRaw)
    ? Math.min(Math.max(0, Math.floor(offsetRaw)), 10_000_000)
    : 0
  const now = new Date()

  const worldRaw = c.req.query('world')?.trim()
  const qRaw = c.req.query('q')?.trim()
  const vocationRaw = c.req.query('vocation')?.trim()
  const minLevelRaw = c.req.query('minLevel')
  const maxLevelRaw = c.req.query('maxLevel')
  const minBidRaw = c.req.query('minBid')
  const maxBidRaw = c.req.query('maxBid')

  const minLevel =
    minLevelRaw != null && minLevelRaw !== '' ? Number(minLevelRaw) : undefined
  const maxLevel =
    maxLevelRaw != null && maxLevelRaw !== '' ? Number(maxLevelRaw) : undefined
  const minBid = minBidRaw != null && minBidRaw !== '' ? Number(minBidRaw) : undefined
  const maxBid = maxBidRaw != null && maxBidRaw !== '' ? Number(maxBidRaw) : undefined

  const minAchievementPointsRaw = c.req.query('minAchievementPoints')
  const maxAchievementPointsRaw = c.req.query('maxAchievementPoints')
  const minBossPointsRaw = c.req.query('minBossPoints')
  const maxBossPointsRaw = c.req.query('maxBossPoints')
  const minCharmPointsRaw = c.req.query('minCharmPoints')
  const maxCharmPointsRaw = c.req.query('maxCharmPoints')
  const transferRaw = c.req.query('transfer')
  const achievementSlugs = parseBazaarSlugFilterList(c.req.query('achievements'))
  const bestiarySlugs = parseBazaarSlugFilterList(c.req.query('bestiary'))
  const bosstiarySlugs = parseBazaarSlugFilterList(c.req.query('bosstiary'))
  const outfitKeys = parseBazaarKeyFilterList(c.req.query('outfits'), { decodeUri: true })
  const storeOutfitKeys = parseBazaarKeyFilterList(c.req.query('storeOutfits'), {
    decodeUri: true,
  })
  const mountIds = parseBazaarSlugFilterList(c.req.query('mounts'))
  const storeMountIds = parseBazaarSlugFilterList(c.req.query('storeMounts'))
  const questKeys = parseBazaarKeyFilterList(c.req.query('quests'), { decodeUri: true })
  const featuredItemKeys = parseBazaarKeyFilterList(c.req.query('featuredItems'), {
    decodeUri: true,
  })

  const minAchievementPoints =
    minAchievementPointsRaw != null && minAchievementPointsRaw !== ''
      ? Number(minAchievementPointsRaw)
      : undefined
  const minBossPoints =
    minBossPointsRaw != null && minBossPointsRaw !== '' ? Number(minBossPointsRaw) : undefined
  const maxAchievementPoints =
    maxAchievementPointsRaw != null && maxAchievementPointsRaw !== ''
      ? Number(maxAchievementPointsRaw)
      : undefined
  const maxBossPoints =
    maxBossPointsRaw != null && maxBossPointsRaw !== '' ? Number(maxBossPointsRaw) : undefined
  const minCharmPoints =
    minCharmPointsRaw != null && minCharmPointsRaw !== '' ? Number(minCharmPointsRaw) : undefined
  const maxCharmPoints =
    maxCharmPointsRaw != null && maxCharmPointsRaw !== '' ? Number(maxCharmPointsRaw) : undefined

  const minAnimusMasteriesRaw = c.req.query('minAnimusMasteries')
  const maxAnimusMasteriesRaw = c.req.query('maxAnimusMasteries')
  const minAnimusMasteries =
    minAnimusMasteriesRaw != null && minAnimusMasteriesRaw !== ''
      ? Number(minAnimusMasteriesRaw)
      : undefined
  const maxAnimusMasteries =
    maxAnimusMasteriesRaw != null && maxAnimusMasteriesRaw !== ''
      ? Number(maxAnimusMasteriesRaw)
      : undefined

  const skillParam = c.req.query('skill')?.trim() ?? ''
  const skillKey =
    skillParam && isBazaarSkillFilterKey(skillParam) ? skillParam : undefined

  const minSkillRaw = c.req.query('minSkill')
  const maxSkillRaw = c.req.query('maxSkill')
  const minSkill =
    minSkillRaw != null && minSkillRaw !== '' ? Number(minSkillRaw) : undefined
  const maxSkill =
    maxSkillRaw != null && maxSkillRaw !== '' ? Number(maxSkillRaw) : undefined

  const finiteErr = firstInvalidFiniteOptional([
    { key: 'minLevel', value: minLevel },
    { key: 'maxLevel', value: maxLevel },
    { key: 'minBid', value: minBid },
    { key: 'maxBid', value: maxBid },
    { key: 'minAchievementPoints', value: minAchievementPoints },
    { key: 'minBossPoints', value: minBossPoints },
    { key: 'maxAchievementPoints', value: maxAchievementPoints },
    { key: 'maxBossPoints', value: maxBossPoints },
    { key: 'minCharmPoints', value: minCharmPoints },
    { key: 'maxCharmPoints', value: maxCharmPoints },
    { key: 'minAnimusMasteries', value: minAnimusMasteries },
    { key: 'maxAnimusMasteries', value: maxAnimusMasteries },
    { key: 'minSkill', value: minSkill },
    { key: 'maxSkill', value: maxSkill },
  ])
  if (finiteErr) return c.json({ error: finiteErr }, 400)

  const conditions: SQL[] = []

  if (scope === 'current') {
    const live = and(isNotNull(auctions.auctionEnd), gt(auctions.auctionEnd, now))
    if (live) conditions.push(live)
  } else if (scope === 'historical') {
    const past = or(isNull(auctions.auctionEnd), lte(auctions.auctionEnd, now))
    if (past) conditions.push(past)
  }

  if (worldRaw) {
    const w = sqlLikeFragment(worldRaw)
    if (w) conditions.push(ilike(auctions.world, `%${w}%`))
  }
  if (qRaw) {
    const q = sqlLikeFragment(qRaw)
    if (q) conditions.push(ilike(auctions.characterName, `%${q}%`))
  }
  if (vocationRaw && isBazaarVocationSlug(vocationRaw)) {
    const vals = bazaarVocationDbValues(vocationRaw)
    conditions.push(inArray(auctions.vocation, [...vals]))
  }
  if (minLevel != null) conditions.push(gte(auctions.level, minLevel))
  if (maxLevel != null) conditions.push(lte(auctions.level, maxLevel))
  if (minBid != null) conditions.push(gte(auctions.bidValue, minBid))
  if (maxBid != null) conditions.push(lte(auctions.bidValue, maxBid))

  if (minAchievementPoints != null) {
    conditions.push(
      gte(sql`COALESCE(${auctions.achievementPoints}, 0)`, minAchievementPoints),
    )
  }
  if (minBossPoints != null) {
    conditions.push(gte(sql`COALESCE(${auctions.bossPoints}, 0)`, minBossPoints))
  }
  if (maxAchievementPoints != null) {
    conditions.push(
      lte(sql`COALESCE(${auctions.achievementPoints}, 0)`, maxAchievementPoints),
    )
  }
  if (maxBossPoints != null) {
    conditions.push(lte(sql`COALESCE(${auctions.bossPoints}, 0)`, maxBossPoints))
  }
  if (minCharmPoints != null) {
    conditions.push(gte(sql`COALESCE(${auctions.charmPointsTotal}, 0)`, minCharmPoints))
  }
  if (maxCharmPoints != null) {
    conditions.push(lte(sql`COALESCE(${auctions.charmPointsTotal}, 0)`, maxCharmPoints))
  }
  if (minAnimusMasteries != null) {
    conditions.push(gte(sql`COALESCE(${auctions.animusMasteries}, 0)`, minAnimusMasteries))
  }
  if (maxAnimusMasteries != null) {
    conditions.push(lte(sql`COALESCE(${auctions.animusMasteries}, 0)`, maxAnimusMasteries))
  }
  if (skillKey && (minSkill != null || maxSkill != null)) {
    const expr = bazaarSkillValueExpr(skillKey)
    if (minSkill != null) conditions.push(gte(expr, minSkill))
    if (maxSkill != null) conditions.push(lte(expr, maxSkill))
  }
  if (transferRaw === '1') {
    conditions.push(eq(auctions.transfer, true))
  }

  if (achievementSlugs.length > 0) {
    conditions.push(
      sql`EXISTS (
        SELECT 1 FROM auction_achievements aa
        WHERE aa.auction_row_id = ${auctions.id}
        AND aa.slug IN (${sql.join(
          achievementSlugs.map((s) => sql`${s}`),
          sql`, `,
        )})
      )`,
    )
  }
  for (const slug of bestiarySlugs) {
    conditions.push(
      sql`EXISTS (
        SELECT 1 FROM auction_bestiary ab
        WHERE ab.auction_row_id = ${auctions.id} AND ab.slug = ${slug}
      )`,
    )
  }
  for (const slug of bosstiarySlugs) {
    conditions.push(
      sql`EXISTS (
        SELECT 1 FROM auction_bosstiary abo
        WHERE abo.auction_row_id = ${auctions.id} AND abo.slug = ${slug}
      )`,
    )
  }
  for (const ok of outfitKeys) {
    const parsed = parseOutfitFilterKey(ok)
    if (!parsed) continue
    const { lookTypeIds, tier } = parsed
    const inList = sql.join(lookTypeIds.map((id) => sql`${id}`), sql`, `)
    const typeList = sql.join(
      auctionOutfitDbTypesForTierFilter(tier).map((t) => sql`${t}`),
      sql`, `,
    )
    conditions.push(
      sql`EXISTS (
        SELECT 1 FROM auction_outfits o
        WHERE o.auction_row_id = ${auctions.id}
        AND o.type IN (${typeList})
        AND o.look_type_id IN (${inList})
      )`,
    )
  }
  for (const ok of storeOutfitKeys) {
    const parsed = parseOutfitFilterKey(ok)
    if (!parsed) continue
    const { lookTypeIds, tier } = parsed
    const inList = sql.join(lookTypeIds.map((id) => sql`${id}`), sql`, `)
    const typeList = sql.join(
      auctionOutfitDbTypesForTierFilter(tier).map((t) => sql`${t}`),
      sql`, `,
    )
    conditions.push(
      sql`EXISTS (
        SELECT 1 FROM auction_store_outfits so
        WHERE so.auction_row_id = ${auctions.id}
        AND so.type IN (${typeList})
        AND so.look_type_id IN (${inList})
      )`,
    )
  }
  for (const mid of mountIds) {
    conditions.push(
      sql`EXISTS (
        SELECT 1 FROM auction_mounts m
        WHERE m.auction_row_id = ${auctions.id} AND m.mount_id = ${mid}
      )`,
    )
  }
  for (const mid of storeMountIds) {
    conditions.push(
      sql`EXISTS (
        SELECT 1 FROM auction_store_mounts sm
        WHERE sm.auction_row_id = ${auctions.id} AND sm.mount_id = ${mid}
      )`,
    )
  }
  for (const qk of questKeys) {
    conditions.push(
      sql`EXISTS (
        SELECT 1 FROM auction_quests q
        WHERE q.auction_row_id = ${auctions.id} AND q.quest_key = ${qk}
      )`,
    )
  }
  for (const ik of featuredItemKeys) {
    conditions.push(
      sql`EXISTS (
        SELECT 1 FROM auction_featured_items fi
        WHERE fi.auction_row_id = ${auctions.id} AND fi.item_key = ${ik}
      )`,
    )
  }

  const whereSql = combineAnd(conditions)

  /** Primary sort from the client; always tie-break by row id so OFFSET/LIMIT pages are stable in Postgres. */
  const primaryOrderBy = (() => {
    switch (sort) {
      case 'auction_end_asc':
        return asc(auctions.auctionEnd)
      case 'level_desc':
        return desc(auctions.level)
      case 'level_asc':
        return asc(auctions.level)
      case 'bid_desc':
        return desc(auctions.bidValue)
      case 'bid_asc':
        return asc(auctions.bidValue)
      case 'name_asc':
        return asc(auctions.characterName)
      case 'name_desc':
        return desc(auctions.characterName)
      case 'scraped_desc':
        return desc(auctions.scrapedAt)
      case 'achievement_points_desc':
        return desc(sql`COALESCE(${auctions.achievementPoints}, 0)`)
      case 'achievement_points_asc':
        return asc(sql`COALESCE(${auctions.achievementPoints}, 0)`)
      case 'boss_points_desc':
        return desc(sql`COALESCE(${auctions.bossPoints}, 0)`)
      case 'boss_points_asc':
        return asc(sql`COALESCE(${auctions.bossPoints}, 0)`)
      case 'charm_points_desc':
        return desc(sql`COALESCE(${auctions.charmPointsTotal}, 0)`)
      case 'charm_points_asc':
        return asc(sql`COALESCE(${auctions.charmPointsTotal}, 0)`)
      case 'auction_end_desc':
      default:
        return desc(auctions.auctionEnd)
    }
  })()

  const base = db
    .select({
      auctionId: auctions.auctionId,
      bidValue: auctions.bidValue,
      hasBeenBidded: auctions.hasBeenBidded,
      auctionEnd: auctions.auctionEnd,
      scrapedAt: auctions.scrapedAt,
      listing: auctions,
      character: characters,
    })
    .from(auctions)
    .leftJoin(characters, eq(auctions.characterName, characters.name))

  const scoped = whereSql ? base.where(whereSql) : base

  const countBase = db
    .select({ total: count() })
    .from(auctions)
    .leftJoin(characters, eq(auctions.characterName, characters.name))
  const countScoped = whereSql ? countBase.where(whereSql) : countBase

  const [countRow, rows] = await Promise.all([
    countScoped,
    scoped.orderBy(primaryOrderBy, desc(auctions.id)).offset(offset).limit(limit),
  ])

  const total = Number(countRow[0]?.total ?? 0)

  const rowIds = rows.map((r) => r.listing.id)
  const countMap = await catalogCountsByAuctionRowIds(rowIds)

  const itemKeys = new Set<string>()
  const listingQuestKeySet = new Set<string>()
  for (const r of rows) {
    const rawItems = r.listing.items ?? []
    if (Array.isArray(rawItems)) {
      for (const s of rawItems) {
        if (typeof s === 'string' && s.trim() !== '') itemKeys.add(s.trim())
      }
    }
    const rawQuests = r.listing.quests ?? []
    if (Array.isArray(rawQuests)) {
      for (const s of rawQuests) {
        if (typeof s === 'string' && s.trim() !== '') listingQuestKeySet.add(s.trim())
      }
    }
  }
  const itemKeyList = [...itemKeys]
  const questKeyList = [...listingQuestKeySet]
  const [totRow] = await db.select({ n: count() }).from(characters)
  const totalCharacters = Number(totRow?.n ?? 0)
  const [itemPopulationPctByKey, questPopulationPctByKey] =
    totalCharacters > 0
      ? await Promise.all([
          itemKeyList.length > 0
            ? getRarityCatalogPctsForMetric(db, 'item', itemKeyList, totalCharacters)
            : Promise.resolve(undefined),
          questKeyList.length > 0
            ? getRarityCatalogPctsForMetric(db, 'quest', questKeyList, totalCharacters)
            : Promise.resolve(undefined),
        ])
      : [undefined, undefined]

  /** True when a single large page request still does not cover the full result set (not normal 20-row pagination). */
  const truncated =
    limit >= 500 && total > offset + rows.length

  return c.json({
    total,
    truncated,
    auctions: rows.map((r) => ({
      auctionId: r.auctionId,
      bidValue: r.bidValue,
      hasBeenBidded: r.hasBeenBidded,
      auctionEnd: r.auctionEnd?.toISOString() ?? null,
      scrapedAt: r.scrapedAt.toISOString(),
      character: serializeBazaarListCharacter(
        r.listing,
        r.character,
        countMap.get(r.listing.id) ?? {
          outfitCount: 0,
          storeOutfitCount: 0,
          mountCount: 0,
          storeMountCount: 0,
          storeLineCount: 0,
        },
        itemPopulationPctByKey,
        questPopulationPctByKey,
      ),
    })),
  })
})
