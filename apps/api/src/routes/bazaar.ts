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
  auction,
  auctionMounts,
  auctionOutfits,
  auctionStoreItems,
  auctionStoreMounts,
  auctionStoreOutfits,
  characters,
  compendiumOwner,
} from '@tibiagram/db/schema'
import {
  auctionOutfitDbTypesForTierFilter,
  BAZAAR_AUCTION_SCOPE_VALUES,
  BAZAAR_AUCTION_SORT_LEGACY,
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
import { firstServerSaveOnOrAfterAuctionEndSql } from '../lib/bazaar-auction-server-save-sql'
import { sqlLikeFragment } from '../lib/sql-strings'
import {
  bazaarSkillValueExpr,
  catalogCountsByAuctionRowIds,
  combineAnd,
  parseOutfitFilterKey,
  serializeAuctionListCharacter,
  type Char,
  type Listing,
} from './bazaar-helpers'

const bazaarScopeQuery = z.enum(
  [...BAZAAR_AUCTION_SCOPE_VALUES] as [string, ...string[]],
)
const bazaarSortQuery = z.enum(
  [...BAZAAR_AUCTION_SORT_VALUES] as [string, ...string[]],
)

export const bazaarRoutes = new Hono()

/** Full population % snapshot for web clients (tinting filters, cards, character views). */
bazaarRoutes.get('/bazaar/rarity-snapshot', async (c) => {
  const snap = await getRarityPopulationSnapshot(db)
  c.header('Cache-Control', 'public, max-age=60, s-maxage=120, stale-while-revalidate=300')
  return c.json(snap)
})

bazaarRoutes.get('/bazaar/auctions', async (c) => {
  const scopeParsed = bazaarScopeQuery.safeParse(c.req.query('scope') ?? 'all')
  if (!scopeParsed.success) return c.json({ error: 'invalid_scope' }, 400)
  const sortParamRaw = c.req.query('sort') ?? 'auction_end_asc'
  const sortParam = BAZAAR_AUCTION_SORT_LEGACY[sortParamRaw] ?? sortParamRaw
  const sortParsed = bazaarSortQuery.safeParse(sortParam)
  if (!sortParsed.success) return c.json({ error: 'invalid_sort' }, 400)
  const scope = scopeParsed.data
  const sort = sortParsed.data
  /** Default high enough for full bazaar UIs; cap protects accidental huge queries. */
  const limit = Math.min(5000, Math.max(1, Number(c.req.query('limit')) || 2000))
  const offsetRaw = Number(c.req.query('offset'))
  const offset = Number.isFinite(offsetRaw)
    ? Math.min(Math.max(0, Math.floor(offsetRaw)), 10_000_000)
    : 0
  const worldRaw = c.req.query('world')?.trim()
  const qRaw = (c.req.query('character_name') ?? c.req.query('q'))?.trim()
  const vocationRaw = c.req.query('vocation')?.trim()
  const minLevelRaw = c.req.query('min_level') ?? c.req.query('minLevel')
  const maxLevelRaw = c.req.query('max_level') ?? c.req.query('maxLevel')
  const minBidRaw = c.req.query('min_bid_value') ?? c.req.query('minBid')
  const maxBidRaw = c.req.query('max_bid_value') ?? c.req.query('maxBid')

  const minLevel =
    minLevelRaw != null && minLevelRaw !== '' ? Number(minLevelRaw) : undefined
  const maxLevel =
    maxLevelRaw != null && maxLevelRaw !== '' ? Number(maxLevelRaw) : undefined
  const minBid = minBidRaw != null && minBidRaw !== '' ? Number(minBidRaw) : undefined
  const maxBid = maxBidRaw != null && maxBidRaw !== '' ? Number(maxBidRaw) : undefined

  const minAchievementPointsRaw =
    c.req.query('min_achievement_points') ?? c.req.query('minAchievementPoints')
  const maxAchievementPointsRaw =
    c.req.query('max_achievement_points') ?? c.req.query('maxAchievementPoints')
  const minBossPointsRaw = c.req.query('min_boss_points') ?? c.req.query('minBossPoints')
  const maxBossPointsRaw = c.req.query('max_boss_points') ?? c.req.query('maxBossPoints')
  const minCharmPointsRaw = c.req.query('min_charm_points_total') ?? c.req.query('minCharmPoints')
  const maxCharmPointsRaw = c.req.query('max_charm_points_total') ?? c.req.query('maxCharmPoints')
  const transferRaw = c.req.query('transfer')
  const achievementSlugs = parseBazaarSlugFilterList(
    c.req.query('achievement_slugs') ?? c.req.query('achievements'),
  )
  const bestiarySlugs = parseBazaarSlugFilterList(
    c.req.query('bestiary_slugs') ?? c.req.query('bestiary'),
  )
  const bosstiarySlugs = parseBazaarSlugFilterList(
    c.req.query('bosstiary_slugs') ?? c.req.query('bosstiary'),
  )
  const outfitKeys = parseBazaarKeyFilterList(
    c.req.query('outfit_keys') ?? c.req.query('outfits'),
    { decodeUri: true },
  )
  const storeOutfitKeys = parseBazaarKeyFilterList(
    c.req.query('store_outfit_keys') ?? c.req.query('storeOutfits'),
    { decodeUri: true },
  )
  const mountIds = parseBazaarSlugFilterList(c.req.query('mount_ids') ?? c.req.query('mounts'))
  const storeMountIds = parseBazaarSlugFilterList(
    c.req.query('store_mount_ids') ?? c.req.query('storeMounts'),
  )
  const questKeys = parseBazaarKeyFilterList(c.req.query('quest_keys') ?? c.req.query('quests'), {
    decodeUri: true,
  })
  const featuredItemKeys = parseBazaarKeyFilterList(
    c.req.query('featured_item_keys') ?? c.req.query('featuredItems'),
    { decodeUri: true },
  )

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

  const minAnimusMasteriesRaw =
    c.req.query('min_animus_masteries') ?? c.req.query('minAnimusMasteries')
  const maxAnimusMasteriesRaw =
    c.req.query('max_animus_masteries') ?? c.req.query('maxAnimusMasteries')
  const minAnimusMasteries =
    minAnimusMasteriesRaw != null && minAnimusMasteriesRaw !== ''
      ? Number(minAnimusMasteriesRaw)
      : undefined
  const maxAnimusMasteries =
    maxAnimusMasteriesRaw != null && maxAnimusMasteriesRaw !== ''
      ? Number(maxAnimusMasteriesRaw)
      : undefined

  const skillParam = (c.req.query('skill_key') ?? c.req.query('skill'))?.trim() ?? ''
  const skillKey =
    skillParam && isBazaarSkillFilterKey(skillParam) ? skillParam : undefined

  const minSkillRaw = c.req.query('min_skill_value') ?? c.req.query('minSkill')
  const maxSkillRaw = c.req.query('max_skill_value') ?? c.req.query('maxSkill')
  const minSkill =
    minSkillRaw != null && minSkillRaw !== '' ? Number(minSkillRaw) : undefined
  const maxSkill =
    maxSkillRaw != null && maxSkillRaw !== '' ? Number(maxSkillRaw) : undefined

  const finiteErr = firstInvalidFiniteOptional([
    { key: 'min_level', value: minLevel },
    { key: 'max_level', value: maxLevel },
    { key: 'min_bid_value', value: minBid },
    { key: 'max_bid_value', value: maxBid },
    { key: 'min_achievement_points', value: minAchievementPoints },
    { key: 'min_boss_points', value: minBossPoints },
    { key: 'max_achievement_points', value: maxAchievementPoints },
    { key: 'max_boss_points', value: maxBossPoints },
    { key: 'min_charm_points_total', value: minCharmPoints },
    { key: 'max_charm_points_total', value: maxCharmPoints },
    { key: 'min_animus_masteries', value: minAnimusMasteries },
    { key: 'max_animus_masteries', value: maxAnimusMasteries },
    { key: 'min_skill_value', value: minSkill },
    { key: 'max_skill_value', value: maxSkill },
  ])
  if (finiteErr) return c.json({ error: finiteErr }, 400)

  const conditions: SQL[] = []

  const firstSs = firstServerSaveOnOrAfterAuctionEndSql(auction.auctionEnd)

  if (scope === 'current') {
    const live = and(isNotNull(auction.auctionEnd), lte(sql`now()`, firstSs))
    if (live) conditions.push(live)
  } else if (scope === 'historical') {
    const past = or(isNull(auction.auctionEnd), gt(sql`now()`, firstSs))
    if (past) conditions.push(past)
  }

  if (worldRaw) {
    const w = sqlLikeFragment(worldRaw)
    if (w) conditions.push(ilike(auction.world, `%${w}%`))
  }
  if (qRaw) {
    const q = sqlLikeFragment(qRaw)
    if (q) conditions.push(ilike(auction.characterName, `%${q}%`))
  }
  if (vocationRaw && isBazaarVocationSlug(vocationRaw)) {
    const vals = bazaarVocationDbValues(vocationRaw)
    conditions.push(inArray(auction.vocation, [...vals]))
  }
  if (minLevel != null) conditions.push(gte(auction.level, minLevel))
  if (maxLevel != null) conditions.push(lte(auction.level, maxLevel))
  if (minBid != null) conditions.push(gte(auction.bidValue, minBid))
  if (maxBid != null) conditions.push(lte(auction.bidValue, maxBid))

  if (minAchievementPoints != null) {
    conditions.push(
      gte(sql`COALESCE(${auction.achievementPoints}, 0)`, minAchievementPoints),
    )
  }
  if (minBossPoints != null) {
    conditions.push(gte(sql`COALESCE(${auction.bossPoints}, 0)`, minBossPoints))
  }
  if (maxAchievementPoints != null) {
    conditions.push(
      lte(sql`COALESCE(${auction.achievementPoints}, 0)`, maxAchievementPoints),
    )
  }
  if (maxBossPoints != null) {
    conditions.push(lte(sql`COALESCE(${auction.bossPoints}, 0)`, maxBossPoints))
  }
  if (minCharmPoints != null) {
    conditions.push(gte(sql`COALESCE(${auction.charmPointsTotal}, 0)`, minCharmPoints))
  }
  if (maxCharmPoints != null) {
    conditions.push(lte(sql`COALESCE(${auction.charmPointsTotal}, 0)`, maxCharmPoints))
  }
  if (minAnimusMasteries != null) {
    conditions.push(gte(sql`COALESCE(${auction.animusMasteries}, 0)`, minAnimusMasteries))
  }
  if (maxAnimusMasteries != null) {
    conditions.push(lte(sql`COALESCE(${auction.animusMasteries}, 0)`, maxAnimusMasteries))
  }
  if (skillKey && (minSkill != null || maxSkill != null)) {
    const expr = bazaarSkillValueExpr(skillKey)
    if (minSkill != null) conditions.push(gte(expr, minSkill))
    if (maxSkill != null) conditions.push(lte(expr, maxSkill))
  }
  if (transferRaw === '1') {
    conditions.push(eq(auction.transfer, true))
  }

  if (achievementSlugs.length > 0) {
    conditions.push(
      sql`EXISTS (
        SELECT 1 FROM compendium_achievements ca
        WHERE ca.owner_kind = ${compendiumOwner.auction}::compendium_owner_kind
        AND ca.owner_id = ${auction.id}
        AND ca.slug IN (${sql.join(
          achievementSlugs.map((s) => sql`${s}`),
          sql`, `,
        )})
      )`,
    )
  }
  for (const slug of bestiarySlugs) {
    conditions.push(
      sql`EXISTS (
        SELECT 1 FROM compendium_bestiary cb
        WHERE cb.owner_kind = ${compendiumOwner.auction}::compendium_owner_kind
        AND cb.owner_id = ${auction.id} AND cb.slug = ${slug}
      )`,
    )
  }
  for (const slug of bosstiarySlugs) {
    conditions.push(
      sql`EXISTS (
        SELECT 1 FROM compendium_bosstiary cbo
        WHERE cbo.owner_kind = ${compendiumOwner.auction}::compendium_owner_kind
        AND cbo.owner_id = ${auction.id} AND cbo.slug = ${slug}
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
        WHERE o.auction_row_id = ${auction.id}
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
        WHERE so.auction_row_id = ${auction.id}
        AND so.type IN (${typeList})
        AND so.look_type_id IN (${inList})
      )`,
    )
  }
  for (const mid of mountIds) {
    conditions.push(
      sql`EXISTS (
        SELECT 1 FROM auction_mounts m
        WHERE m.auction_row_id = ${auction.id} AND m.mount_id = ${mid}
      )`,
    )
  }
  for (const mid of storeMountIds) {
    conditions.push(
      sql`EXISTS (
        SELECT 1 FROM auction_store_mounts sm
        WHERE sm.auction_row_id = ${auction.id} AND sm.mount_id = ${mid}
      )`,
    )
  }
  for (const qk of questKeys) {
    conditions.push(
      sql`EXISTS (
        SELECT 1 FROM auction_quests q
        WHERE q.auction_row_id = ${auction.id} AND q.quest_key = ${qk}
      )`,
    )
  }
  for (const ik of featuredItemKeys) {
    conditions.push(
      sql`EXISTS (
        SELECT 1 FROM auction_featured_items fi
        WHERE fi.auction_row_id = ${auction.id} AND fi.item_key = ${ik}
      )`,
    )
  }

  const whereSql = combineAnd(conditions)

  /** Primary sort from the client; always tie-break by row id so OFFSET/LIMIT pages are stable in Postgres. */
  const primaryOrderBy = (() => {
    switch (sort) {
      case 'auction_end_asc':
        return asc(auction.auctionEnd)
      case 'level_desc':
        return desc(auction.level)
      case 'level_asc':
        return asc(auction.level)
      case 'bid_value_desc':
        return desc(auction.bidValue)
      case 'bid_value_asc':
        return asc(auction.bidValue)
      case 'character_name_asc':
        return asc(auction.characterName)
      case 'character_name_desc':
        return desc(auction.characterName)
      case 'updated_at_desc':
        return desc(auction.updatedAt)
      case 'updated_at_asc':
        return asc(auction.updatedAt)
      case 'achievement_points_desc':
        return desc(sql`COALESCE(${auction.achievementPoints}, 0)`)
      case 'achievement_points_asc':
        return asc(sql`COALESCE(${auction.achievementPoints}, 0)`)
      case 'boss_points_desc':
        return desc(sql`COALESCE(${auction.bossPoints}, 0)`)
      case 'boss_points_asc':
        return asc(sql`COALESCE(${auction.bossPoints}, 0)`)
      case 'charm_points_total_desc':
        return desc(sql`COALESCE(${auction.charmPointsTotal}, 0)`)
      case 'charm_points_total_asc':
        return asc(sql`COALESCE(${auction.charmPointsTotal}, 0)`)
      case 'auction_end_desc':
      default:
        return desc(auction.auctionEnd)
    }
  })()

  const base = db
    .select({
      auctionId: auction.auctionId,
      bidValue: auction.bidValue,
      hasBeenBidded: auction.hasBeenBidded,
      auctionEnd: auction.auctionEnd,
      updatedAt: auction.updatedAt,
      listing: auction,
      character: characters,
    })
    .from(auction)
    .leftJoin(characters, eq(auction.characterName, characters.name))

  const scoped = whereSql ? base.where(whereSql) : base

  const countBase = db
    .select({ total: count() })
    .from(auction)
    .leftJoin(characters, eq(auction.characterName, characters.name))
  const countScoped = whereSql ? countBase.where(whereSql) : countBase

  const [countRow, rows] = await Promise.all([
    countScoped,
    scoped.orderBy(primaryOrderBy, desc(auction.id)).offset(offset).limit(limit),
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
      updatedAt: r.updatedAt.toISOString(),
      character: serializeAuctionListCharacter(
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
