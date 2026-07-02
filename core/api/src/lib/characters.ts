import { and, count, eq, inArray } from 'drizzle-orm'
import {
  getAchievementCooccurrencePcts,
  getActiveMwcTitlesForWorld,
  getEffectiveAchievementIds,
  getEffectiveBestiaryProgress,
  getEffectiveBosstiaryProgress,
  getEffectiveQuestKeys,
  getRarityCatalogPctsForMetric,
  getRarityPopulationSnapshot,
  loadCharacterInputCompendium,
  replaceCharacterInputCompendium,
  type Db,
} from '@tibia-true-face/db'
import { characterData, characters, userCharacters } from '@tibia-true-face/db/schema'
import {
  resolveAchievementCatalogEntryById,
} from '@tibia-true-face/shared/catalog/achievementCatalogLookup'
import {
  auctionQuestKeysMatchWikiEntry,
  buildWikiQuestEntryByAuctionKeyMap,
  canonicalAuctionQuestSlugSet,
  questPopulationPctForWikiEntry,
  resolveQuestCatalogEntryForAuctionKey,
} from '@tibia-true-face/shared/catalog/questCatalogLookup'
import {
  CHARACTER_PROVENANCE,
  mergeCharacterProvenance,
  type AchievementCategory,
  type AchievementAvailability,
  achievementAvailabilityDetailForId,
  buildAchievementQuestLinkMaps,
  type BestiaryProgress,
  type BosstiaryProgress,
  mergeBestiaryProgress,
  mergeBosstiaryProgress,
  normalizeBestiaryEntrySlug,
  normalizeBosstiaryEntrySlug,
  normalizeCharacterName,
  newVerificationToken,
  normalizeSnowflakeInput,
  parseTibiaAchievementPaste,
  dedupeCompendiumAchievementIds,
} from '@tibia-true-face/shared'
import {
  fetchTibiaDataCharacter,
} from '@tibia-true-face/tibia-data'

import { getPublicWikiCatalog, type PublicWikiCatalog } from '@tibia-true-face/tibia-wiki'

import {
  compareSubjectExists,
  loadCompareSubjectCompendium,
  parseCompareRouteSubject,
  type CompareSubjectCompletenessBreakdown,
} from './compareSubject'
import { snapshotToCharacterTibiaDataRow } from './tibiaDataSnapshot'

export async function createUserCharacterLink(
  db: Db,
  userId: string,
  characterName: string,
) {
  const name = normalizeCharacterName(characterName)
  const full = await fetchTibiaDataCharacter(name)

  const [existing] = await db
    .select()
    .from(characters)
    .where(eq(characters.name, name))
    .limit(1)

  const prov = mergeCharacterProvenance(
    existing?.provenance,
    CHARACTER_PROVENANCE.tibiaData,
  )
  const now = new Date()

  let char: typeof characters.$inferSelect
  if (existing) {
    char = existing
  } else {
    const [inserted] = await db
      .insert(characters)
      .values({
        name,
        provenance: CHARACTER_PROVENANCE.tibiaData,
        sourceUpdatedAt: now,
      })
      .returning()
    if (!inserted) throw new Error('createUserCharacterLink: insert failed')
    char = inserted
  }

  if (full) {
    const [ctd] = await db
      .insert(characterData)
      .values(snapshotToCharacterTibiaDataRow(char.id, full.snapshot, now))
      .returning()
    const [updated] = await db
      .update(characters)
      .set({
        characterDataId: ctd!.id,
        provenance: prov,
        sourceUpdatedAt: now,
        updatedAt: now,
      })
      .where(eq(characters.id, char.id))
      .returning()
    if (updated) char = updated
  } else if (existing) {
    const [updated] = await db
      .update(characters)
      .set({
        provenance: prov,
        sourceUpdatedAt: now,
        updatedAt: now,
      })
      .where(eq(characters.id, existing.id))
      .returning()
    char = updated
  }

  const token = newVerificationToken()

  await db
    .insert(userCharacters)
    .values({
      userId,
      characterId: char!.id,
      verificationToken: token,
    })
    .onConflictDoUpdate({
      target: [userCharacters.userId, userCharacters.characterId],
      set: {
        verificationToken: token,
      },
    })

  const [link] = await db
    .select()
    .from(userCharacters)
    .where(
      and(
        eq(userCharacters.userId, userId),
        eq(userCharacters.characterId, char!.id),
      ),
    )
    .limit(1)

  return { character: char!, verificationToken: link!.verificationToken }
}

export async function verifyUserCharacter(
  db: Db,
  userId: string,
  characterId: string,
) {
  let cid: string
  try {
    cid = normalizeSnowflakeInput(characterId)
  } catch {
    return { ok: false as const, error: 'invalid_id' }
  }
  const [link] = await db
    .select()
    .from(userCharacters)
    .where(
      and(
        eq(userCharacters.userId, userId),
        eq(userCharacters.characterId, cid),
      ),
    )
    .limit(1)

  if (!link) return { ok: false as const, error: 'not_found' }

  const [ch] = await db
    .select()
    .from(characters)
    .where(eq(characters.id, cid))
    .limit(1)

  if (!ch) return { ok: false as const, error: 'character_missing' }

  if (link.verifiedAt) {
    return { ok: true as const }
  }

  if (link.verificationAttempts >= 10) {
    return { ok: false as const, error: 'too_many_attempts' }
  }

  let full: Awaited<ReturnType<typeof fetchTibiaDataCharacter>>
  try {
    full = await fetchTibiaDataCharacter(ch.name)
  } catch {
    return { ok: false as const, error: 'upstream_failed' }
  }

  const skipVerificationTokenCheck =
    process.env.NODE_ENV !== 'production' &&
    (process.env.TTF_NEXT_DEV === '1' || process.env.TTF_NEXT_DEV === 'true')
  const comment = full?.character.comment ?? ''
  if (!skipVerificationTokenCheck && !comment.includes(link.verificationToken)) {
    await db
      .update(userCharacters)
      .set({ verificationAttempts: link.verificationAttempts + 1 })
      .where(
        and(
          eq(userCharacters.userId, userId),
          eq(userCharacters.characterId, cid),
        ),
      )
    return { ok: false as const, error: 'token_mismatch' }
  }

  const now = new Date()
  await db.transaction(async (tx) => {
    if (full) {
      const [ctd] = await tx
        .insert(characterData)
        .values(snapshotToCharacterTibiaDataRow(ch.id, full.snapshot, now))
        .returning()
      await tx
        .update(characters)
        .set({
          characterDataId: ctd!.id,
          updatedAt: now,
        })
        .where(eq(characters.id, cid))
    }

    await tx
      .update(userCharacters)
      .set({ verifiedAt: now, verificationAttempts: 0 })
      .where(
        and(
          eq(userCharacters.userId, userId),
          eq(userCharacters.characterId, cid),
        ),
      )
  })

  return { ok: true as const }
}

/** Re-fetch Tibia Data API `/character/:name` and attach a fresh `character_data` snapshot. */
export async function refreshCharacterFromTibiaData(
  db: Db,
  userId: string,
  characterId: string,
) {
  let cid: string
  try {
    cid = normalizeSnowflakeInput(characterId)
  } catch {
    return { ok: false as const, error: 'invalid_id' }
  }

  const [link] = await db
    .select()
    .from(userCharacters)
    .where(
      and(
        eq(userCharacters.userId, userId),
        eq(userCharacters.characterId, cid),
      ),
    )
    .limit(1)

  if (!link?.verifiedAt) {
    return { ok: false as const, error: 'not_verified' }
  }

  const [ch] = await db
    .select()
    .from(characters)
    .where(eq(characters.id, cid))
    .limit(1)
  if (!ch) return { ok: false as const, error: 'character_missing' }

  let full: Awaited<ReturnType<typeof fetchTibiaDataCharacter>>
  try {
    full = await fetchTibiaDataCharacter(ch.name)
  } catch {
    return { ok: false as const, error: 'upstream_failed' }
  }
  const now = new Date()
  if (!full) {
    return { ok: false as const, error: 'tibia_data_not_found' }
  }

  const [ctd] = await db
    .insert(characterData)
    .values(snapshotToCharacterTibiaDataRow(ch.id, full.snapshot, now))
    .returning()

  const prov = mergeCharacterProvenance(ch.provenance, CHARACTER_PROVENANCE.tibiaData)

  await db
    .update(characters)
    .set({
      characterDataId: ctd!.id,
      provenance: prov,
      sourceUpdatedAt: now,
      updatedAt: now,
    })
    .where(eq(characters.id, cid))

  return { ok: true as const }
}

export async function applyAchievementPaste(
  db: Db,
  userId: string,
  characterId: string,
  raw: string,
) {
  let cid: string
  try {
    cid = normalizeSnowflakeInput(characterId)
  } catch {
    return { ok: false as const, error: 'invalid_id' }
  }
  const [link] = await db
    .select()
    .from(userCharacters)
    .where(
      and(
        eq(userCharacters.userId, userId),
        eq(userCharacters.characterId, cid),
      ),
    )
    .limit(1)

  if (!link?.verifiedAt) {
    return { ok: false as const, error: 'not_verified' }
  }

  const wiki = getPublicWikiCatalog()
  const parsed = parseTibiaAchievementPaste(raw, wiki)
  const earnedIds = dedupeCompendiumAchievementIds(parsed.earnedIds)

  const [before] = await db
    .select()
    .from(characters)
    .where(eq(characters.id, cid))
    .limit(1)

  const cur = await loadCharacterInputCompendium(db, cid)
  await replaceCharacterInputCompendium(db, cid, {
    ...cur,
    inputAchievements: earnedIds,
  })

  await db
    .update(characters)
    .set({
      provenance: mergeCharacterProvenance(
        before?.provenance,
        CHARACTER_PROVENANCE.paste,
      ),
      updatedAt: new Date(),
    })
    .where(eq(characters.id, cid))

  const warnNoEarnedMarkers =
    parsed.mode === 'html' &&
    parsed.catalog.length > 0 &&
    parsed.earnedIds.length === 0

  return {
    ok: true as const,
    count: earnedIds.length,
    catalogCount: parsed.catalog.length,
    mode: parsed.mode,
    ...(warnNoEarnedMarkers
      ? {
          warning:
            'Parsed the table but found no unlocked rows (expected non-grey rows with enabled checkboxes). Try a different paste or a plain name-per-line list.',
        }
      : {}),
  }
}

export async function applyCharacterInput(
  db: Db,
  userId: string,
  characterId: string,
  patch: {
    inputAchievements?: string[]
    inputBestiary?: BestiaryProgress | null
    inputBosstiary?: BosstiaryProgress | null
  },
) {
  let cid: string
  try {
    cid = normalizeSnowflakeInput(characterId)
  } catch {
    return { ok: false as const, error: 'invalid_id' }
  }
  const [link] = await db
    .select()
    .from(userCharacters)
    .where(
      and(
        eq(userCharacters.userId, userId),
        eq(userCharacters.characterId, cid),
      ),
    )
    .limit(1)

  if (!link?.verifiedAt) {
    return { ok: false as const, error: 'not_verified' }
  }

  const [before] = await db
    .select()
    .from(characters)
    .where(eq(characters.id, cid))
    .limit(1)
  if (!before) return { ok: false as const, error: 'character_missing' }

  const hasAny =
    patch.inputAchievements !== undefined ||
    patch.inputBestiary !== undefined ||
    patch.inputBosstiary !== undefined
  if (!hasAny) return { ok: false as const, error: 'empty_patch' }

  const cur = await loadCharacterInputCompendium(db, cid)
  const next = {
    inputAchievements:
      patch.inputAchievements !== undefined
        ? patch.inputAchievements.filter(Boolean)
        : cur.inputAchievements,
    inputBestiary:
      patch.inputBestiary !== undefined ? patch.inputBestiary : cur.inputBestiary,
    inputBosstiary:
      patch.inputBosstiary !== undefined ? patch.inputBosstiary : cur.inputBosstiary,
  }

  await replaceCharacterInputCompendium(db, cid, next)

  await db
    .update(characters)
    .set({
      provenance: mergeCharacterProvenance(
      before.provenance,
      CHARACTER_PROVENANCE.paste,
    ),
      updatedAt: new Date(),
    })
    .where(eq(characters.id, cid))

  return { ok: true as const }
}

function bestiarySlugMapFromProgress(
  p: BestiaryProgress | null,
  wiki: PublicWikiCatalog,
): Map<
  string,
  { step: number; kills: number; masteryUnlocked: boolean; displayName: string | null }
> {
  const norm = mergeBestiaryProgress({ entries: [] }, p ?? { entries: [] })
  const m = new Map<
    string,
    { step: number; kills: number; masteryUnlocked: boolean; displayName: string | null }
  >()
  for (const e of norm.entries) {
    const slug = normalizeBestiaryEntrySlug(e)
    const row = wiki.bestiary.find((b) => b.slug === slug)
    m.set(slug, {
      step: e.step,
      kills: e.kills,
      masteryUnlocked: e.masteryUnlocked,
      displayName: row?.name ?? slug,
    })
  }
  return m
}

function bosstiarySlugMapFromProgress(
  p: BosstiaryProgress | null,
  wiki: PublicWikiCatalog,
): Map<string, { step: number; kills: number; displayName: string | null }> {
  const norm = mergeBosstiaryProgress({ entries: [] }, p ?? { entries: [] })
  const m = new Map<string, { step: number; kills: number; displayName: string | null }>()
  for (const e of norm.entries) {
    const slug = normalizeBosstiaryEntrySlug(e)
    const row = wiki.bosstiary.find((b) => b.slug === slug)
    m.set(slug, {
      step: e.step,
      kills: e.kills,
      displayName: row?.name ?? slug,
    })
  }
  return m
}

type CompareAchievementRowBase = {
  /** Tibia client achievement id (`rarity_catalog.slug`). */
  achievementId: string
  populationPct: number
  onA: boolean
  onB: boolean
}

export type CompareAchievementRow = CompareAchievementRowBase & {
  displayName: string
  spoiler: string | null
  category: AchievementCategory
  points: number | null
  grade: number | null
  coOccurrencePct: number
  availability: AchievementAvailability
  availableFrom: string | null
  availableUntil: string | null
  linkedQuestSlugs: string[]
  mwcTitle: string | null
  questTimeRaw: string | null
}

async function enrichCompareAchievementRows(
  db: Db,
  subjectAchievements: Set<string>,
  rows: CompareAchievementRowBase[],
  options?: {
    world?: string | null
    worldB?: string | null
    subjectAchievementsB?: Set<string>
  },
): Promise<{
  rows: CompareAchievementRow[]
  cohortSize: number
  cohortMinOverlap: number
}> {
  const wiki = getPublicWikiCatalog()
  const questLinks = buildAchievementQuestLinkMaps(wiki)
  const [activeMwcA, activeMwcB] = await Promise.all([
    options?.world != null ? getActiveMwcTitlesForWorld(db, options.world) : Promise.resolve(null),
    options?.worldB != null
      ? getActiveMwcTitlesForWorld(db, options.worldB)
      : Promise.resolve(null),
  ])
  const ownedB = options?.subjectAchievementsB

  const candidateIds = rows.map((r) => r.achievementId)
  const { cohortSize, cohortMinOverlap, bySlug } = await getAchievementCooccurrencePcts(
    db,
    [...subjectAchievements],
    candidateIds,
  )

  const availabilityRank = (a: AchievementAvailability): number => {
    switch (a) {
      case 'unlocked':
        return 0
      case 'available':
        return 1
      case 'mwc_unknown':
        return 2
      case 'seasonal':
        return 3
      case 'mwc_inactive':
        return 4
      case 'blocked':
        return 5
      default:
        return 6
    }
  }

  const mergeAvailability = (
    detailA: ReturnType<typeof achievementAvailabilityDetailForId>,
    detailB: ReturnType<typeof achievementAvailabilityDetailForId> | null,
    row: CompareAchievementRowBase,
  ): typeof detailA => {
    if (!detailB || !ownedB) return detailA
    if (row.onA && row.onB) return detailA
    if (row.onA && !row.onB) return detailB
    if (!row.onA && row.onB) return detailA
    return availabilityRank(detailA.availability) >= availabilityRank(detailB.availability)
      ? detailA
      : detailB
  }

  return {
    cohortSize,
    cohortMinOverlap,
    rows: rows.map((r) => {
      const entry = resolveAchievementCatalogEntryById(wiki, r.achievementId)
      const detailA = achievementAvailabilityDetailForId(subjectAchievements, r.achievementId, {
        catalog: wiki,
        questLinks,
        activeMwcTitlesLower: activeMwcA,
        world: options?.world ?? null,
      })
      const detailB =
        ownedB != null
          ? achievementAvailabilityDetailForId(ownedB, r.achievementId, {
              catalog: wiki,
              questLinks,
              activeMwcTitlesLower: activeMwcB,
              world: options?.worldB ?? null,
            })
          : null
      const detail = mergeAvailability(detailA, detailB, r)
      return {
        ...r,
        displayName: entry?.name ?? r.achievementId,
        spoiler: entry?.spoiler ?? null,
        category: entry?.category ?? 'misc',
        points: entry?.points ?? null,
        grade: entry?.grade ?? null,
        coOccurrencePct: bySlug.get(r.achievementId) ?? 0,
        availability: detail.availability,
        availableFrom: detail.availableFrom,
        availableUntil: detail.availableUntil,
        linkedQuestSlugs: [...detail.linkedQuestSlugs],
        mwcTitle: detail.mwcTitle,
        questTimeRaw: detail.questTimeRaw,
      }
    }),
  }
}

export type CompareCompendiumResult = {
  mode: 'duo' | 'solo'
  subjectAName: string
  subjectBName?: string
  totalCharacters: number
  completeness: {
    a: CompareSubjectCompletenessBreakdown | null
    b?: CompareSubjectCompletenessBreakdown | null
  }
  achievements: {
    totalA: number
    totalB: number
    onlyA: string[]
    onlyB: string[]
    both: string[]
    /** Profiles with similar achievement progress to Character A (≥85% overlap). */
    cohortSize: number
    /** Shared achievements required to enter the cohort. */
    cohortMinOverlap: number
    rows: CompareAchievementRow[]
  }
  bestiary: {
    totalA: number
    totalB: number
    onlyA: string[]
    onlyB: string[]
    both: string[]
    rows: {
      slug: string
      populationPct: number
      displayNameA: string | null
      displayNameB: string | null
      a: { step: number; kills: number; masteryUnlocked: boolean } | null
      b: { step: number; kills: number; masteryUnlocked: boolean } | null
    }[]
  }
  bosstiary: {
    totalA: number
    totalB: number
    onlyA: string[]
    onlyB: string[]
    both: string[]
    rows: {
      slug: string
      populationPct: number
      displayNameA: string | null
      displayNameB: string | null
      a: { step: number; kills: number } | null
      b: { step: number; kills: number } | null
    }[]
  }
  quests: {
    totalA: number
    totalB: number
    onlyA: string[]
    onlyB: string[]
    both: string[]
    rows: {
      slug: string
      populationPct: number
      onA: boolean
      onB: boolean
      displayName: string
      legend: string | null
    }[]
  }
}

export async function compareCharacters(
  db: Db,
  aRouteId: string,
  bRouteId: string,
): Promise<CompareCompendiumResult> {
  const subjectA = parseCompareRouteSubject(aRouteId)
  const subjectB = parseCompareRouteSubject(bRouteId)
  if (!subjectA || !subjectB) throw new Error('invalid_id')

  const [existsA, existsB] = await Promise.all([
    compareSubjectExists(db, subjectA),
    compareSubjectExists(db, subjectB),
  ])
  if (!existsA || !existsB) throw new Error('invalid_id')

  const [
    [totRow],
    sideA,
    sideB,
  ] = await Promise.all([
    db.select({ n: count() }).from(characters),
    loadCompareSubjectCompendium(db, subjectA),
    loadCompareSubjectCompendium(db, subjectB),
  ])
  if (!sideA || !sideB) throw new Error('invalid_id')

  const totalCharacters = Number(totRow?.n ?? 0)
  const setAchA = sideA.achievements
  const setAchB = sideB.achievements
  const setQuestA = sideA.quests
  const setQuestB = sideB.quests
  const progBestA = sideA.bestiary
  const progBestB = sideB.bestiary
  const progBossA = sideA.bosstiary
  const progBossB = sideB.bosstiary

  const onlyAchA = [...setAchA].filter((s) => !setAchB.has(s)).sort((x, y) => x.localeCompare(y))
  const onlyAchB = [...setAchB].filter((s) => !setAchA.has(s)).sort((x, y) => x.localeCompare(y))
  const bothAch = [...setAchA].filter((s) => setAchB.has(s)).sort((x, y) => x.localeCompare(y))

  const achSlugs = [...new Set([...setAchA, ...setAchB])]

  const wiki = getPublicWikiCatalog()

  const mapBestA = bestiarySlugMapFromProgress(progBestA, wiki)
  const mapBestB = bestiarySlugMapFromProgress(progBestB, wiki)
  const setBestA = new Set(mapBestA.keys())
  const setBestB = new Set(mapBestB.keys())
  const onlyBestA = [...setBestA].filter((s) => !setBestB.has(s)).sort((x, y) => x.localeCompare(y))
  const onlyBestB = [...setBestB].filter((s) => !setBestA.has(s)).sort((x, y) => x.localeCompare(y))
  const bothBest = [...setBestA].filter((s) => setBestB.has(s)).sort((x, y) => x.localeCompare(y))
  const bestSlugs = [...new Set([...setBestA, ...setBestB])]

  const mapBossA = bosstiarySlugMapFromProgress(progBossA, wiki)
  const mapBossB = bosstiarySlugMapFromProgress(progBossB, wiki)
  const setBossA = new Set(mapBossA.keys())
  const setBossB = new Set(mapBossB.keys())
  const onlyBossA = [...setBossA].filter((s) => !setBossB.has(s)).sort((x, y) => x.localeCompare(y))
  const onlyBossB = [...setBossB].filter((s) => !setBossA.has(s)).sort((x, y) => x.localeCompare(y))
  const bothBoss = [...setBossA].filter((s) => setBossB.has(s)).sort((x, y) => x.localeCompare(y))
  const bossSlugs = [...new Set([...setBossA, ...setBossB])]

  const questSlugs = [...new Set([...setQuestA, ...setQuestB])]

  const [achPop, bestPop, bossPop, questPop] = await Promise.all([
    getRarityCatalogPctsForMetric(db, 'achievement', achSlugs, totalCharacters),
    getRarityCatalogPctsForMetric(db, 'bestiary', bestSlugs, totalCharacters),
    getRarityCatalogPctsForMetric(db, 'bosstiary', bossSlugs, totalCharacters),
    getRarityCatalogPctsForMetric(db, 'quest', questSlugs, totalCharacters),
  ])

  const questAuctionMap = buildWikiQuestEntryByAuctionKeyMap(wiki)

  const canonQuestA = canonicalAuctionQuestSlugSet(setQuestA, questAuctionMap)
  const canonQuestB = canonicalAuctionQuestSlugSet(setQuestB, questAuctionMap)
  const onlyQuestA = [...canonQuestA]
    .filter((s) => !canonQuestB.has(s))
    .sort((x, y) => x.localeCompare(y))
  const onlyQuestB = [...canonQuestB]
    .filter((s) => !canonQuestA.has(s))
    .sort((x, y) => x.localeCompare(y))
  const bothQuest = [...canonQuestA]
    .filter((s) => canonQuestB.has(s))
    .sort((x, y) => x.localeCompare(y))

  const achRowBases = [...new Set([...setAchA, ...setAchB])]
    .sort((x, y) => x.localeCompare(y))
    .map((achievementId) => ({
      achievementId,
      populationPct: achPop.get(achievementId) ?? 0,
      onA: setAchA.has(achievementId),
      onB: setAchB.has(achievementId),
    }))

  const { rows: achRows, cohortSize, cohortMinOverlap } = await enrichCompareAchievementRows(
    db,
    setAchA,
    achRowBases,
    { world: sideA.world, worldB: sideB.world, subjectAchievementsB: setAchB },
  )

  const bestRows = [...new Set([...setBestA, ...setBestB])]
    .sort((x, y) => x.localeCompare(y))
    .map((slug) => {
      const ra = mapBestA.get(slug)
      const rb = mapBestB.get(slug)
      return {
        slug,
        populationPct: bestPop.get(slug) ?? 0,
        displayNameA: ra?.displayName ?? null,
        displayNameB: rb?.displayName ?? null,
        a: ra
          ? {
              step: ra.step,
              kills: ra.kills,
              masteryUnlocked: ra.masteryUnlocked,
            }
          : null,
        b: rb
          ? {
              step: rb.step,
              kills: rb.kills,
              masteryUnlocked: rb.masteryUnlocked,
            }
          : null,
      }
    })

  const bossRows = [...new Set([...setBossA, ...setBossB])]
    .sort((x, y) => x.localeCompare(y))
    .map((slug) => {
      const ra = mapBossA.get(slug)
      const rb = mapBossB.get(slug)
      return {
        slug,
        populationPct: bossPop.get(slug) ?? 0,
        displayNameA: ra?.displayName ?? null,
        displayNameB: rb?.displayName ?? null,
        a: ra ? { step: ra.step, kills: ra.kills } : null,
        b: rb ? { step: rb.step, kills: rb.kills } : null,
      }
    })

  type QuestAgg = {
    canon: string
    entry: ReturnType<typeof resolveQuestCatalogEntryForAuctionKey>
    rawKeys: Set<string>
    onA: boolean
    onB: boolean
  }
  const questAggs = new Map<string, QuestAgg>()
  for (const k of questSlugs) {
    const entry = resolveQuestCatalogEntryForAuctionKey(wiki, k, questAuctionMap)
    const canon = entry?.slug ?? k
    let agg = questAggs.get(canon)
    if (!agg) {
      agg = { canon, entry, rawKeys: new Set(), onA: false, onB: false }
      questAggs.set(canon, agg)
    }
    agg.rawKeys.add(k)
    if (setQuestA.has(k)) agg.onA = true
    if (setQuestB.has(k)) agg.onB = true
  }

  const questRows = [...questAggs.values()]
    .sort((a, b) => a.canon.localeCompare(b.canon))
    .map((agg) => {
      let pct = 0
      for (const rk of agg.rawKeys) {
        pct = Math.max(pct, questPop.get(rk) ?? 0)
      }
      return {
        slug: agg.canon,
        populationPct: pct,
        onA: agg.onA,
        onB: agg.onB,
        displayName: agg.entry?.name ?? agg.canon,
        legend: agg.entry?.legend ?? null,
      }
    })

  return {
    mode: 'duo',
    subjectAName: sideA.displayName,
    subjectBName: sideB.displayName,
    totalCharacters,
    completeness: {
      a: sideA.completeness,
      b: sideB.completeness,
    },
    achievements: {
      totalA: setAchA.size,
      totalB: setAchB.size,
      onlyA: onlyAchA,
      onlyB: onlyAchB,
      both: bothAch,
      cohortSize,
      cohortMinOverlap,
      rows: achRows,
    },
    bestiary: {
      totalA: setBestA.size,
      totalB: setBestB.size,
      onlyA: onlyBestA,
      onlyB: onlyBestB,
      both: bothBest,
      rows: bestRows,
    },
    bosstiary: {
      totalA: setBossA.size,
      totalB: setBossB.size,
      onlyA: onlyBossA,
      onlyB: onlyBossB,
      both: bothBoss,
      rows: bossRows,
    },
    quests: {
      totalA: setQuestA.size,
      totalB: setQuestB.size,
      onlyA: onlyQuestA,
      onlyB: onlyQuestB,
      both: bothQuest,
      rows: questRows,
    },
  }
}

/**
 * Full TibiaWiki catalog rows with this character's progress and global population % (rarity snapshot).
 */
export async function compareCharacterWithCatalog(
  db: Db,
  aRouteId: string,
): Promise<CompareCompendiumResult> {
  const subjectA = parseCompareRouteSubject(aRouteId)
  if (!subjectA) throw new Error('invalid_id')

  const exists = await compareSubjectExists(db, subjectA)
  if (!exists) throw new Error('invalid_id')

  const [[totRow], snapshot, sideA] = await Promise.all([
    db.select({ n: count() }).from(characters),
    getRarityPopulationSnapshot(db),
    loadCompareSubjectCompendium(db, subjectA),
  ])
  if (!sideA) throw new Error('invalid_id')

  const setAchA = sideA.achievements
  const setQuestA = sideA.quests
  const progBestA = sideA.bestiary
  const progBossA = sideA.bosstiary
  const totalCharacters = Number(totRow?.n ?? 0)

  const achPct = snapshot.byMetric.achievement
  const questPct = snapshot.byMetric.quest
  const bestPct = snapshot.byMetric.bestiary
  const bossPct = snapshot.byMetric.bosstiary

  const wiki = getPublicWikiCatalog()
  const questAuctionKeysLower = new Set([...setQuestA].map((k) => k.toLowerCase()))

  const mapBestA = bestiarySlugMapFromProgress(progBestA, wiki)
  const mapBossA = bosstiarySlugMapFromProgress(progBossA, wiki)
  const setBestA = new Set(mapBestA.keys())
  const setBossA = new Set(mapBossA.keys())

  const achSeen = new Set<string>()
  const achRowBases: CompareAchievementRowBase[] = []
  for (const entry of wiki.achievements) {
    const achievementId = entry.achievementId?.trim()
    if (!achievementId || achSeen.has(achievementId)) continue
    achSeen.add(achievementId)
    achRowBases.push({
      achievementId,
      populationPct: achPct[achievementId] ?? 0,
      onA: setAchA.has(achievementId),
      onB: false,
    })
  }
  achRowBases.sort((x, y) => x.achievementId.localeCompare(y.achievementId))

  const { rows: achRows, cohortSize, cohortMinOverlap } = await enrichCompareAchievementRows(
    db,
    setAchA,
    achRowBases,
    { world: sideA.world },
  )

  const questSeen = new Set<string>()
  const questRows: CompareCompendiumResult['quests']['rows'] = []
  for (const entry of wiki.quests) {
    const slug = entry.slug
    if (questSeen.has(slug)) continue
    questSeen.add(slug)
    questRows.push({
      slug,
      populationPct: questPopulationPctForWikiEntry(questPct, entry),
      onA: auctionQuestKeysMatchWikiEntry(questAuctionKeysLower, entry),
      onB: false,
      displayName: entry.name ?? slug,
      legend: entry.legend ?? null,
    })
  }
  questRows.sort((x, y) => x.slug.localeCompare(y.slug))

  const bestSeen = new Set<string>()
  const bestRows: CompareCompendiumResult['bestiary']['rows'] = []
  for (const entry of wiki.bestiary) {
    const slug = entry.slug
    if (bestSeen.has(slug)) continue
    bestSeen.add(slug)
    const ra = mapBestA.get(slug)
    bestRows.push({
      slug,
      populationPct: bestPct[slug] ?? 0,
      displayNameA: ra?.displayName ?? null,
      displayNameB: null,
      a: ra
        ? { step: ra.step, kills: ra.kills, masteryUnlocked: ra.masteryUnlocked }
        : null,
      b: null,
    })
  }
  bestRows.sort((x, y) => x.slug.localeCompare(y.slug))

  const bossSeen = new Set<string>()
  const bossRows: CompareCompendiumResult['bosstiary']['rows'] = []
  for (const entry of wiki.bosstiary) {
    const slug = entry.slug
    if (bossSeen.has(slug)) continue
    bossSeen.add(slug)
    const ra = mapBossA.get(slug)
    bossRows.push({
      slug,
      populationPct: bossPct[slug] ?? 0,
      displayNameA: ra?.displayName ?? null,
      displayNameB: null,
      a: ra ? { step: ra.step, kills: ra.kills } : null,
      b: null,
    })
  }
  bossRows.sort((x, y) => x.slug.localeCompare(y.slug))

  return {
    mode: 'solo',
    subjectAName: sideA.displayName,
    totalCharacters,
    completeness: {
      a: sideA.completeness,
    },
    achievements: {
      totalA: setAchA.size,
      totalB: 0,
      onlyA: [],
      onlyB: [],
      both: [],
      cohortSize,
      cohortMinOverlap,
      rows: achRows,
    },
    bestiary: {
      totalA: setBestA.size,
      totalB: 0,
      onlyA: [],
      onlyB: [],
      both: [],
      rows: bestRows,
    },
    bosstiary: {
      totalA: setBossA.size,
      totalB: 0,
      onlyA: [],
      onlyB: [],
      both: [],
      rows: bossRows,
    },
    quests: {
      totalA: setQuestA.size,
      totalB: 0,
      onlyA: [],
      onlyB: [],
      both: [],
      rows: questRows,
    },
  }
}
