import { Hono } from 'hono'
import { z } from 'zod'
import { and, asc, count, eq, ilike } from 'drizzle-orm'
import {
  getEffectiveAchievementSlugs,
  getEffectiveBestiaryProgress,
  getEffectiveBosstiaryProgress,
  getLinkedAuctionCompendiumSlugSets,
  getPointStatSnapshotForCharacter,
  getRarityCatalogPctsForMetric,
  loadCharacterInputCompendium,
} from '@tibia-true-face/db'
import {
  bazaarItemTradeRarityEligible,
  bazaarTradeItemKey,
  expandOutfitRarityQueryKeys,
  formatAuctionCompareSubjectId,
  normalizeSnowflakeInput,
  parseCharacterName,
  toPublicPointStatSnapshot,
  characterCompleteness,
  type BestiaryProgress,
  type BosstiaryProgress,
  type CharacterOutfit,
} from '@tibia-true-face/shared'
import {
  auction,
  characterData,
  characters,
  compendiumAchievements,
  compendiumOwner,
  userCharacters,
} from '@tibia-true-face/db/schema'
import { getPublicWikiCatalog } from '@tibia-true-face/tibia-wiki'
import {
  applyAchievementPaste,
  applyCharacterInput,
  compareCharacters,
  compareCharacterWithCatalog,
  createUserCharacterLink,
  refreshCharacterFromTibiaData,
  verifyUserCharacter,
} from '../lib/characters'
import {
  compareSubjectExists,
  loadCompareSubjectCompendium,
  parseCompareRouteSubject,
} from '../lib/compareSubject'
import { db } from '../lib/db'
import { requireUser } from '../lib/require-user'
import { mergeAuctionAndTibiaProfile } from '../lib/mergeCharacterProfile'
import { sqlLikeFragment } from '../lib/sql-strings'
import {
  auctionListingFieldsForPublicResponse,
  loadAuctionListingCatalogExtras,
} from './characters-helpers'

export const charactersRoutes = new Hono()

charactersRoutes.get('/me/characters', async (c) => {
  const user = await requireUser(c)
  if (!user) return c.json({ error: 'unauthorized' }, 401)

  const rows = await db
    .select({
      character: characters,
      link: userCharacters,
    })
    .from(userCharacters)
    .innerJoin(characters, eq(userCharacters.characterId, characters.id))
    .where(eq(userCharacters.userId, user.id))

  const enriched = await Promise.all(
    rows.map(async (r) => {
      const ch = r.character

      let listing: typeof auction.$inferSelect | null = null
      if (ch.auctionId != null) {
        const [row] = await db
          .select()
          .from(auction)
          .where(eq(auction.auctionId, ch.auctionId))
          .limit(1)
        listing = row ?? null
      }

      let tibiaRow: typeof characterData.$inferSelect | null = null
      if (ch.characterDataId) {
        const [t] = await db
          .select()
          .from(characterData)
          .where(eq(characterData.id, ch.characterDataId))
          .limit(1)
        tibiaRow = t ?? null
      }

      const merged = mergeAuctionAndTibiaProfile(
        listing
          ? {
              auctionEnd: listing.auctionEnd,
              world: listing.world,
              level: listing.level,
              vocation: listing.vocation,
              sex: listing.sex,
              achievementPoints: listing.achievementPoints,
            }
          : null,
        tibiaRow
          ? {
              informationTimestamp: tibiaRow.informationTimestamp,
              world: tibiaRow.world,
              level: tibiaRow.level,
              vocation: tibiaRow.vocation,
              sex: tibiaRow.sex,
              achievementPoints: tibiaRow.achievementPoints,
            }
          : null,
      )

      return {
        ...ch,
        ...auctionListingFieldsForPublicResponse(listing),
        world: merged.world,
        level: merged.level,
        vocation: merged.vocation,
        sex: merged.sex,
        achievementPoints: merged.achievementPoints,
        outfit: ch.outfit ?? listing?.outfit ?? null,
        verifiedAt: r.link.verifiedAt,
        verificationToken: r.link.verifiedAt ? null : r.link.verificationToken,
      }
    }),
  )

  return c.json({ characters: enriched })
})

const addCharacterBody = z.object({
  name: z.string().min(1).max(29),
})

charactersRoutes.post('/characters', async (c) => {
  const user = await requireUser(c)
  if (!user) return c.json({ error: 'unauthorized' }, 401)

  const body = addCharacterBody.safeParse(await c.req.json())
  if (!body.success) return c.json({ error: body.error.flatten() }, 400)

  try {
    const name = parseCharacterName(body.data.name)
    const result = await createUserCharacterLink(db, user.id, name)
    return c.json({
      character: result.character,
      verificationToken: result.verificationToken,
      instructions:
        'Add this code to your character comment on Tibia.com account management, then call POST /characters/:id/verify',
    })
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'error'
    return c.json({ error: msg }, 400)
  }
})

charactersRoutes.get('/characters/:id/verify', (c) =>
  c.json(
    {
      error: 'method_not_allowed',
      hint: 'Use POST with a signed-in session. Browser address bar sends GET, which does not verify.',
    },
    405,
  ),
)

charactersRoutes.post('/characters/:id/verify', async (c) => {
  const user = await requireUser(c)
  if (!user) return c.json({ error: 'unauthorized' }, 401)

  const id = c.req.param('id')
  const result = await verifyUserCharacter(db, user.id, id)
  if (!result.ok) {
    const status =
      result.error === 'too_many_attempts'
        ? 429
        : result.error === 'not_found'
          ? 404
          : result.error === 'invalid_id'
            ? 400
            : 400
    const err = result.error
    const body: Record<string, string> = { error: err }
    if (err === 'token_mismatch') {
      body.hint =
        'The verification code was not found in this character’s Tibia.com comment yet (or typo).'
    }
    return c.json(body, status)
  }
  return c.json({ ok: true })
})

charactersRoutes.post('/characters/:id/tibia-data/refresh', async (c) => {
  const user = await requireUser(c)
  if (!user) return c.json({ error: 'unauthorized' }, 401)

  const id = c.req.param('id')
  const result = await refreshCharacterFromTibiaData(db, user.id, id)
  if (!result.ok) {
    const status =
      result.error === 'not_verified'
        ? 403
        : result.error === 'invalid_id'
          ? 400
          : result.error === 'character_missing'
            ? 404
            : 502
    return c.json({ error: result.error }, status)
  }
  return c.json({ ok: true })
})

const pasteBody = z.object({
  raw: z.string().min(1),
})

charactersRoutes.post('/characters/:id/achievements/paste', async (c) => {
  const user = await requireUser(c)
  if (!user) return c.json({ error: 'unauthorized' }, 401)

  const id = c.req.param('id')
  const body = pasteBody.safeParse(await c.req.json())
  if (!body.success) return c.json({ error: body.error.flatten() }, 400)

  const result = await applyAchievementPaste(db, user.id, id, body.data.raw)
  if (!result.ok) {
    return c.json({ error: result.error }, 400)
  }
  return c.json({
    ok: true,
    count: result.count,
    catalogCount: result.catalogCount,
    mode: result.mode,
    ...(result.warning ? { warning: result.warning } : {}),
  })
})

const bestiaryEntryInput = z.object({
  slug: z.string().optional(),
  step: z.number().int().min(0).max(4),
  kills: z.number().int().min(0),
  name: z.string(),
  masteryUnlocked: z.boolean(),
})

const bosstiaryEntryInput = z.object({
  slug: z.string().optional(),
  step: z.number().int().min(0).max(3),
  kills: z.number().int().min(0),
  name: z.string(),
})

const characterInputBody = z
  .object({
    inputAchievements: z.array(z.string()).optional(),
    inputBestiary: z.object({ entries: z.array(bestiaryEntryInput) }).nullable().optional(),
    inputBosstiary: z.object({ entries: z.array(bosstiaryEntryInput) }).nullable().optional(),
  })
  .refine(
    (b) =>
      b.inputAchievements !== undefined ||
      b.inputBestiary !== undefined ||
      b.inputBosstiary !== undefined,
    { message: 'at least one of inputAchievements, inputBestiary, inputBosstiary is required' },
  )

charactersRoutes.patch('/characters/:id/input', async (c) => {
  const user = await requireUser(c)
  if (!user) return c.json({ error: 'unauthorized' }, 401)

  const id = c.req.param('id')
  const body = characterInputBody.safeParse(await c.req.json())
  if (!body.success) return c.json({ error: body.error.flatten() }, 400)

  const result = await applyCharacterInput(
    db,
    user.id,
    id,
    body.data as {
      inputAchievements?: string[]
      inputBestiary?: BestiaryProgress | null
      inputBosstiary?: BosstiaryProgress | null
    },
  )
  if (!result.ok) {
    const status =
      result.error === 'not_verified'
        ? 403
        : result.error === 'invalid_id'
          ? 400
          : result.error === 'empty_patch'
            ? 400
            : 404
    return c.json({ error: result.error }, status)
  }
  return c.json({ ok: true })
})

const outfitBody = z.object({
  outfit: z.object({
    id: z.string().min(1),
    addons: z.number().int().min(0).max(3),
    colors: z.array(z.number().int().min(0).max(255)).length(4),
    mountId: z.union([z.string().min(1), z.null()]).optional(),
  }),
})

charactersRoutes.patch('/characters/:id/outfit', async (c) => {
  const user = await requireUser(c)
  if (!user) return c.json({ error: 'unauthorized' }, 401)

  const id = c.req.param('id')
  let cid: string
  try {
    cid = normalizeSnowflakeInput(id)
  } catch {
    return c.json({ error: 'invalid_id' }, 400)
  }

  const body = outfitBody.safeParse(await c.req.json())
  if (!body.success) return c.json({ error: body.error.flatten() }, 400)

  const [row] = await db
    .select()
    .from(userCharacters)
    .where(and(eq(userCharacters.userId, user.id), eq(userCharacters.characterId, cid)))
    .limit(1)

  if (!row?.verifiedAt) return c.json({ error: 'not_verified' }, 400)

  const [updated] = await db
    .update(characters)
    .set({
      outfit: body.data.outfit as CharacterOutfit,
      updatedAt: new Date(),
    })
    .where(eq(characters.id, cid))
    .returning()

  return c.json({ character: updated })
})

charactersRoutes.get('/characters/lookup', async (c) => {
  const q = c.req.query('name')
  const raw = Array.isArray(q) ? q[0] : q
  if (!raw) return c.json({ error: 'missing_name' }, 400)
  let name: string
  try {
    name = parseCharacterName(raw)
  } catch {
    return c.json({ error: 'invalid_name' }, 400)
  }
  const [ch] = await db.select().from(characters).where(eq(characters.name, name)).limit(1)
  if (!ch) return c.json({ error: 'not_found' }, 404)
  return c.json(ch)
})

charactersRoutes.get('/characters/compare-subject-meta', async (c) => {
  const raw = c.req.query('id')?.trim() ?? ''
  const subject = parseCompareRouteSubject(raw)
  if (!subject) return c.json({ error: 'not_found' }, 404)
  const exists = await compareSubjectExists(db, subject)
  if (!exists) return c.json({ error: 'not_found' }, 404)
  const data = await loadCompareSubjectCompendium(db, subject)
  if (!data) return c.json({ error: 'not_found' }, 404)
  return c.json({
    id: raw,
    name: data.displayName,
    kind: subject.kind,
  })
})

charactersRoutes.get('/characters/search', async (c) => {
  const raw = c.req.query('q')?.trim() ?? ''
  if (!raw) return c.json({ characters: [] as const, bazaar: [] as const })
  const limit = Math.min(30, Math.max(1, Number(c.req.query('limit')) || 20))
  const includeBazaar = c.req.query('includeBazaar') !== '0'

  const out: { id: string; name: string }[] = []
  const seen = new Set<string>()

  try {
    const cid = normalizeSnowflakeInput(raw)
    const [byId] = await db
      .select({
        id: characters.id,
        name: characters.name,
      })
      .from(characters)
      .where(eq(characters.id, cid))
      .limit(1)
    if (byId) {
      seen.add(byId.id)
      out.push(byId)
    }
  } catch {
    /* not a valid snowflake */
  }

  const frag = sqlLikeFragment(raw)
  if (frag.length >= 2) {
    const rows = await db
      .select({
        id: characters.id,
        name: characters.name,
      })
      .from(characters)
      .where(ilike(characters.name, `%${frag}%`))
      .orderBy(asc(characters.name))
      .limit(limit)
    for (const r of rows) {
      if (seen.has(r.id)) continue
      seen.add(r.id)
      out.push(r)
      if (out.length >= limit) break
    }
  }

  const bazaarOut: {
    id: string
    name: string
    world: string | null
    level: number | null
  }[] = []
  const bazaarSeen = new Set<number>()

  if (includeBazaar && frag.length >= 2) {
    const auctionRows = await db
      .select({
        auctionId: auction.auctionId,
        name: auction.characterName,
        world: auction.world,
        level: auction.level,
      })
      .from(auction)
      .where(ilike(auction.characterName, `%${frag}%`))
      .orderBy(asc(auction.characterName))
      .limit(limit)
    for (const r of auctionRows) {
      if (bazaarSeen.has(r.auctionId)) continue
      bazaarSeen.add(r.auctionId)
      bazaarOut.push({
        id: formatAuctionCompareSubjectId(r.auctionId),
        name: r.name,
        world: r.world,
        level: r.level,
      })
      if (bazaarOut.length >= limit) break
    }
  }

  return c.json({
    characters: out.slice(0, limit),
    bazaar: bazaarOut.slice(0, limit),
  })
})

charactersRoutes.get('/characters/:id/compare', async (c) => {
  const id = c.req.param('id')
  try {
    const result = await compareCharacterWithCatalog(db, id)
    return c.json(result)
  } catch {
    return c.json({ error: 'invalid_id' }, 400)
  }
})

charactersRoutes.get('/characters/:id/compare/:otherId', async (c) => {
  const a = c.req.param('id')
  const b = c.req.param('otherId')
  try {
    const result = await compareCharacters(db, a, b)
    return c.json(result)
  } catch {
    return c.json({ error: 'invalid_id' }, 400)
  }
})

charactersRoutes.get('/characters/:id/achievements', async (c) => {
  const id = c.req.param('id')
  let cid: string
  try {
    cid = normalizeSnowflakeInput(id)
  } catch {
    return c.json({ error: 'not_found' }, 404)
  }
  const [ch] = await db.select().from(characters).where(eq(characters.id, cid)).limit(1)

  if (!ch) return c.json({ error: 'not_found' }, 404)

  const pastedRows = await db
    .select({ slug: compendiumAchievements.slug })
    .from(compendiumAchievements)
    .where(
      and(
        eq(compendiumAchievements.ownerKind, compendiumOwner.character),
        eq(compendiumAchievements.ownerId, cid),
      ),
    )
  const bazaarSlugRows =
    ch.auctionId != null
      ? await db
          .select({ slug: compendiumAchievements.slug })
          .from(compendiumAchievements)
          .innerJoin(auction, eq(compendiumAchievements.ownerId, auction.id))
          .where(
            and(
              eq(compendiumAchievements.ownerKind, compendiumOwner.auction),
              eq(auction.auctionId, ch.auctionId),
            ),
          )
      : []

  const pastedSlugs = pastedRows.map((r) => r.slug)
  const auctionSlugs = bazaarSlugRows.map((r) => r.slug)
  const pasteSet = new Set(pastedSlugs)
  const mergedSlugs = [...new Set([...auctionSlugs, ...pastedSlugs])].sort((a, b) =>
    a.localeCompare(b),
  )

  const rows = mergedSlugs.map((slug) => ({
    slug,
    source: pasteSet.has(slug) ? ('paste' as const) : ('auction' as const),
  }))

  const pastedAchievements = rows.filter((r) => r.source === 'paste')
  const fromBazaarAchievements = rows.filter((r) => r.source === 'auction')

  return c.json({
    slugSources: rows,
    pastedAchievements,
    auctionAchievements: fromBazaarAchievements,
  })
})

charactersRoutes.get('/characters/:id', async (c) => {
  const id = c.req.param('id')
  let cid: string
  try {
    cid = normalizeSnowflakeInput(id)
  } catch {
    return c.json({ error: 'not_found' }, 404)
  }
  const [ch] = await db.select().from(characters).where(eq(characters.id, cid)).limit(1)
  if (!ch) return c.json({ error: 'not_found' }, 404)
  const [bestiary, bosstiary, inputComp, compendiumAuctionSlugs] = await Promise.all([
    getEffectiveBestiaryProgress(db, cid),
    getEffectiveBosstiaryProgress(db, cid),
    loadCharacterInputCompendium(db, cid),
    getLinkedAuctionCompendiumSlugSets(db, cid),
  ])

  let listing: typeof auction.$inferSelect | null = null
  let profileAuctionEnd: string | null = null
  if (ch.auctionId != null) {
    const [row] = await db
      .select()
      .from(auction)
      .where(eq(auction.auctionId, ch.auctionId))
      .limit(1)
    listing = row ?? null
    profileAuctionEnd = row?.auctionEnd?.toISOString() ?? null
  }

  let tibiaRow: typeof characterData.$inferSelect | null = null
  if (ch.characterDataId) {
    const [t] = await db
      .select()
      .from(characterData)
      .where(eq(characterData.id, ch.characterDataId))
      .limit(1)
    tibiaRow = t ?? null
  }

  const merged = mergeAuctionAndTibiaProfile(
    listing
      ? {
          auctionEnd: listing.auctionEnd,
          world: listing.world,
          level: listing.level,
          vocation: listing.vocation,
          sex: listing.sex,
          achievementPoints: listing.achievementPoints,
        }
      : null,
    tibiaRow
      ? {
          informationTimestamp: tibiaRow.informationTimestamp,
          world: tibiaRow.world,
          level: tibiaRow.level,
          vocation: tibiaRow.vocation,
          sex: tibiaRow.sex,
          achievementPoints: tibiaRow.achievementPoints,
        }
      : null,
  )

  const listingCatalog =
    listing != null ? await loadAuctionListingCatalogExtras(listing.id) : null

  const [totRow] = await db.select({ n: count() }).from(characters)
  const totalCharacters = Number(totRow?.n ?? 0)
  let rarityPopulationPcts: Record<string, Record<string, number>> | undefined
  if (totalCharacters > 0) {
    const achSlugs = [...(await getEffectiveAchievementSlugs(db, cid))]
    const bestSlugs = bestiary.entries
      .map((e) => e.slug)
      .filter((s): s is string => typeof s === 'string' && s.length > 0)
    const bossSlugs = bosstiary.entries
      .map((e) => e.slug)
      .filter((s): s is string => typeof s === 'string' && s.length > 0)
    const questKeys = Array.isArray(listing?.quests)
      ? listing.quests.filter((q): q is string => typeof q === 'string' && q.trim() !== '')
      : []
    const itemKeys = Array.isArray(listing?.items)
      ? listing.items.filter((q): q is string => typeof q === 'string' && q.trim() !== '')
      : []
    const wikiCatalog = getPublicWikiCatalog()
    const outfitKeysRaw = [
      ...new Set(
        [
          ...(listingCatalog?.outfits ?? []).map((o) => `${o.lookTypeId}:${o.type}`),
          ...(listingCatalog?.storeOutfits ?? []).map((o) => `${o.lookTypeId}:${o.type}`),
        ].filter((k) => k.includes(':') && k.slice(0, k.lastIndexOf(':')).trim() !== ''),
      ),
    ]
    const outfitKeysForFetch = expandOutfitRarityQueryKeys(
      outfitKeysRaw,
      wikiCatalog.outfits,
      merged.sex ?? null,
    )
    const itemByTradeKey = new Map<
      string,
      (typeof wikiCatalog.items)[number]
    >()
    for (const it of wikiCatalog.items) {
      const k = bazaarTradeItemKey(it)
      if (k) itemByTradeKey.set(k, it)
    }
    const itemKeysForRarity = itemKeys.filter((k) => {
      const it = itemByTradeKey.get(k)
      return it != null && bazaarItemTradeRarityEligible(it)
    })
    const mountKeys = [
      ...(listingCatalog?.mounts ?? []),
      ...(listingCatalog?.storeMounts ?? []),
    ].filter((m) => typeof m === 'string' && m.trim() !== '')

    const toRecord = (m: Map<string, number>) => Object.fromEntries(m) as Record<string, number>

    const [
      achP,
      bestP,
      bossP,
      itemP,
      questP,
      outfitP,
      mountP,
    ] = await Promise.all([
      achSlugs.length > 0
        ? getRarityCatalogPctsForMetric(db, 'achievement', achSlugs, totalCharacters)
        : Promise.resolve(new Map<string, number>()),
      bestSlugs.length > 0
        ? getRarityCatalogPctsForMetric(db, 'bestiary', bestSlugs, totalCharacters)
        : Promise.resolve(new Map<string, number>()),
      bossSlugs.length > 0
        ? getRarityCatalogPctsForMetric(db, 'bosstiary', bossSlugs, totalCharacters)
        : Promise.resolve(new Map<string, number>()),
      itemKeysForRarity.length > 0
        ? getRarityCatalogPctsForMetric(db, 'item', itemKeysForRarity, totalCharacters)
        : Promise.resolve(new Map<string, number>()),
      questKeys.length > 0
        ? getRarityCatalogPctsForMetric(db, 'quest', questKeys, totalCharacters)
        : Promise.resolve(new Map<string, number>()),
      outfitKeysForFetch.length > 0
        ? getRarityCatalogPctsForMetric(db, 'outfit', outfitKeysForFetch, totalCharacters)
        : Promise.resolve(new Map<string, number>()),
      mountKeys.length > 0
        ? getRarityCatalogPctsForMetric(db, 'mount', mountKeys, totalCharacters)
        : Promise.resolve(new Map<string, number>()),
    ])

    rarityPopulationPcts = {
      ...(achP.size > 0 ? { achievement: toRecord(achP) } : {}),
      ...(bestP.size > 0 ? { bestiary: toRecord(bestP) } : {}),
      ...(bossP.size > 0 ? { bosstiary: toRecord(bossP) } : {}),
      ...(itemP.size > 0 ? { item: toRecord(itemP) } : {}),
      ...(questP.size > 0 ? { quest: toRecord(questP) } : {}),
      ...(outfitP.size > 0 ? { outfit: toRecord(outfitP) } : {}),
      ...(mountP.size > 0 ? { mount: toRecord(mountP) } : {}),
    }
    if (Object.keys(rarityPopulationPcts).length === 0) rarityPopulationPcts = undefined
  }

  const pointStatSnapshotRaw = await getPointStatSnapshotForCharacter(db, cid)
  const pointStatSnapshot =
    pointStatSnapshotRaw != null
      ? toPublicPointStatSnapshot(pointStatSnapshotRaw)
      : undefined

  const completeness = characterCompleteness({
    bossPoints: listing?.bossPoints ?? null,
    charmPointsTotal: listing?.charmPointsTotal ?? null,
    achievementPoints: merged.achievementPoints,
    unlockedTitles: tibiaRow?.unlockedTitles ?? null,
  })

  return c.json({
    ...ch,
    ...auctionListingFieldsForPublicResponse(listing),
    ...(listingCatalog ?? {
      outfits: null,
      storeOutfits: null,
      mounts: null,
      storeMounts: null,
      storeItems: null,
    }),
    world: merged.world,
    level: merged.level,
    vocation: merged.vocation,
    sex: merged.sex,
    achievementPoints: merged.achievementPoints,
    tibiaDataAchievementPoints: tibiaRow?.achievementPoints ?? null,
    unlockedTitles: tibiaRow?.unlockedTitles ?? null,
    completeness,
    profileAuctionEnd,
    inputAchievements: inputComp.inputAchievements,
    inputBestiary: inputComp.inputBestiary,
    inputBosstiary: inputComp.inputBosstiary,
    compendiumAuctionSlugs,
    bestiary,
    bosstiary,
    outfit: ch.outfit ?? listing?.outfit ?? null,
    ...(rarityPopulationPcts != null ? { rarityPopulationPcts } : {}),
    ...(pointStatSnapshot != null ? { pointStatSnapshot } : {}),
  })
})
