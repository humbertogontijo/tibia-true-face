import { and, count, eq, inArray } from 'drizzle-orm'
import {
  getEffectiveAchievementSlugs,
  getEffectiveBestiaryProgress,
  getEffectiveBosstiaryProgress,
  getRarityCatalogPctsForMetric,
  loadCharacterInputCompendium,
  replaceCharacterInputCompendium,
  type Db,
} from '@tibiagram/db'
import { characterTibiaData, characters, userCharacters } from '@tibiagram/db/schema'
import { resolveAchievementCatalogEntry } from '@tibiagram/shared/catalog/achievementCatalogLookup'
import {
  CHARACTER_PROVENANCE,
  mergeCharacterProvenance,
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
} from '@tibiagram/shared'
import {
  type TibiaDataCharacterSnapshotFields,
  fetchTibiaDataCharacter,
} from '@tibiagram/tibia-data'

import { getPublicWikiCatalog } from '@tibiagram/tibia-wiki'

function snapshotToCharacterTibiaDataRow(
  characterId: string,
  snapshot: TibiaDataCharacterSnapshotFields,
  now: Date,
) {
  return {
    characterId,
    informationTimestamp: snapshot.informationTimestamp,
    name: snapshot.name,
    title: snapshot.title,
    unlockedTitles: snapshot.unlockedTitles,
    sex: snapshot.sex,
    vocation: snapshot.vocation,
    level: snapshot.level,
    world: snapshot.world,
    residence: snapshot.residence,
    achievementPoints: snapshot.achievementPoints,
    lastLogin: snapshot.lastLogin,
    accountStatus: snapshot.accountStatus,
    comment: snapshot.comment,
    guildName: snapshot.guildName,
    guildRank: snapshot.guildRank,
    accountCreated: snapshot.accountCreated,
    loyaltyTitle: snapshot.loyaltyTitle,
    achievements: snapshot.achievements,
    otherCharacters: snapshot.otherCharacters,
    createdAt: now,
    updatedAt: now,
  }
}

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
      .insert(characterTibiaData)
      .values(snapshotToCharacterTibiaDataRow(char.id, full.snapshot, now))
      .returning()
    const [updated] = await db
      .update(characters)
      .set({
        tibiaDataId: ctd!.id,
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
        verifiedAt: null,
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

  if (link.verificationAttempts >= 10) {
    return { ok: false as const, error: 'too_many_attempts' }
  }

  await db
    .update(userCharacters)
    .set({ verificationAttempts: link.verificationAttempts + 1 })
    .where(
      and(
        eq(userCharacters.userId, userId),
        eq(userCharacters.characterId, cid),
      ),
    )

  const full = await fetchTibiaDataCharacter(ch.name)
  const now = new Date()
  if (full) {
    const [ctd] = await db
      .insert(characterTibiaData)
      .values(snapshotToCharacterTibiaDataRow(ch.id, full.snapshot, now))
      .returning()
    await db
      .update(characters)
      .set({
        tibiaDataId: ctd!.id,
        updatedAt: now,
      })
      .where(eq(characters.id, cid))
  }

  const comment = full?.character.comment ?? ''
  if (!comment.includes(link.verificationToken)) {
    return { ok: false as const, error: 'token_mismatch' }
  }

  await db
    .update(userCharacters)
    .set({ verifiedAt: new Date(), verificationAttempts: 0 })
    .where(
      and(
        eq(userCharacters.userId, userId),
        eq(userCharacters.characterId, cid),
      ),
    )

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

  const parsed = parseTibiaAchievementPaste(raw)

  const [before] = await db
    .select()
    .from(characters)
    .where(eq(characters.id, cid))
    .limit(1)

  const cur = await loadCharacterInputCompendium(db, cid)
  await replaceCharacterInputCompendium(db, cid, {
    ...cur,
    inputAchievements: parsed.earnedSlugs.filter(Boolean),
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
    parsed.earnedSlugs.length === 0

  return {
    ok: true as const,
    count: parsed.earnedSlugs.length,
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

function bestiarySlugMapFromProgress(p: BestiaryProgress | null): Map<
  string,
  { step: number; kills: number; masteryUnlocked: boolean; displayName: string | null }
> {
  const norm = mergeBestiaryProgress({ entries: [] }, p ?? { entries: [] })
  const m = new Map<
    string,
    { step: number; kills: number; masteryUnlocked: boolean; displayName: string | null }
  >()
  for (const e of norm.entries) {
    m.set(normalizeBestiaryEntrySlug(e), {
      step: e.step,
      kills: e.kills,
      masteryUnlocked: e.masteryUnlocked,
      displayName: e.name ?? null,
    })
  }
  return m
}

function bosstiarySlugMapFromProgress(p: BosstiaryProgress | null): Map<
  string,
  { step: number; kills: number; displayName: string | null }
> {
  const norm = mergeBosstiaryProgress({ entries: [] }, p ?? { entries: [] })
  const m = new Map<string, { step: number; kills: number; displayName: string | null }>()
  for (const e of norm.entries) {
    m.set(normalizeBosstiaryEntrySlug(e), {
      step: e.step,
      kills: e.kills,
      displayName: e.name ?? null,
    })
  }
  return m
}

export type CompareCompendiumResult = {
  totalCharacters: number
  achievements: {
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
      spoiler: string | null
    }[]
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
}

export async function compareCharacters(
  db: Db,
  aId: string,
  bId: string,
): Promise<CompareCompendiumResult> {
  let a: string
  let b: string
  try {
    a = normalizeSnowflakeInput(aId)
    b = normalizeSnowflakeInput(bId)
  } catch {
    throw new Error('invalid_id')
  }

  const existing = await db
    .select({ id: characters.id })
    .from(characters)
    .where(inArray(characters.id, [a, b]))
  if (existing.length !== 2) throw new Error('invalid_id')

  const [
    [totRow],
    setAchA,
    setAchB,
    progBestA,
    progBestB,
    progBossA,
    progBossB,
  ] = await Promise.all([
    db.select({ n: count() }).from(characters),
    getEffectiveAchievementSlugs(db, a),
    getEffectiveAchievementSlugs(db, b),
    getEffectiveBestiaryProgress(db, a),
    getEffectiveBestiaryProgress(db, b),
    getEffectiveBosstiaryProgress(db, a),
    getEffectiveBosstiaryProgress(db, b),
  ])
  const totalCharacters = Number(totRow?.n ?? 0)

  const onlyAchA = [...setAchA].filter((s) => !setAchB.has(s)).sort((x, y) => x.localeCompare(y))
  const onlyAchB = [...setAchB].filter((s) => !setAchA.has(s)).sort((x, y) => x.localeCompare(y))
  const bothAch = [...setAchA].filter((s) => setAchB.has(s)).sort((x, y) => x.localeCompare(y))

  const achSlugs = [...new Set([...setAchA, ...setAchB])]

  const mapBestA = bestiarySlugMapFromProgress(progBestA)
  const mapBestB = bestiarySlugMapFromProgress(progBestB)
  const setBestA = new Set(mapBestA.keys())
  const setBestB = new Set(mapBestB.keys())
  const onlyBestA = [...setBestA].filter((s) => !setBestB.has(s)).sort((x, y) => x.localeCompare(y))
  const onlyBestB = [...setBestB].filter((s) => !setBestA.has(s)).sort((x, y) => x.localeCompare(y))
  const bothBest = [...setBestA].filter((s) => setBestB.has(s)).sort((x, y) => x.localeCompare(y))
  const bestSlugs = [...new Set([...setBestA, ...setBestB])]

  const mapBossA = bosstiarySlugMapFromProgress(progBossA)
  const mapBossB = bosstiarySlugMapFromProgress(progBossB)
  const setBossA = new Set(mapBossA.keys())
  const setBossB = new Set(mapBossB.keys())
  const onlyBossA = [...setBossA].filter((s) => !setBossB.has(s)).sort((x, y) => x.localeCompare(y))
  const onlyBossB = [...setBossB].filter((s) => !setBossA.has(s)).sort((x, y) => x.localeCompare(y))
  const bothBoss = [...setBossA].filter((s) => setBossB.has(s)).sort((x, y) => x.localeCompare(y))
  const bossSlugs = [...new Set([...setBossA, ...setBossB])]

  const [achPop, bestPop, bossPop] = await Promise.all([
    getRarityCatalogPctsForMetric(db, 'achievement', achSlugs, totalCharacters),
    getRarityCatalogPctsForMetric(db, 'bestiary', bestSlugs, totalCharacters),
    getRarityCatalogPctsForMetric(db, 'bosstiary', bossSlugs, totalCharacters),
  ])

  const wiki = getPublicWikiCatalog()
  const achRows = [...new Set([...setAchA, ...setAchB])]
    .sort((x, y) => x.localeCompare(y))
    .map((slug) => {
      const entry = resolveAchievementCatalogEntry(wiki, slug)
      return {
        slug,
        populationPct: achPop.get(slug) ?? 0,
        onA: setAchA.has(slug),
        onB: setAchB.has(slug),
        displayName: entry?.name ?? slug,
        spoiler: entry?.spoiler ?? null,
      }
    })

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

  return {
    totalCharacters,
    achievements: {
      totalA: setAchA.size,
      totalB: setAchB.size,
      onlyA: onlyAchA,
      onlyB: onlyAchB,
      both: bothAch,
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
  }
}
