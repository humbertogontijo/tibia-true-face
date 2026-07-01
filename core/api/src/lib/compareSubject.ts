import { eq } from 'drizzle-orm'
import {
  getEffectiveAchievementIds,
  getEffectiveAchievementIdsForTibiaAuction,
  getEffectiveBestiaryProgress,
  getEffectiveBestiaryProgressForTibiaAuction,
  getEffectiveBosstiaryProgress,
  getEffectiveBosstiaryProgressForTibiaAuction,
  getEffectiveQuestKeys,
  getEffectiveQuestKeysForTibiaAuction,
  type Db,
} from '@tibia-true-face/db'
import { auction, characterData, characters } from '@tibia-true-face/db/schema'
import {
  characterCompleteness,
  normalizeSnowflakeInput,
  parseCompareSubjectId,
  type CharacterCompletenessInput,
  type ParsedCompareSubjectId,
} from '@tibia-true-face/shared'
import type { BestiaryProgress, BosstiaryProgress } from '@tibia-true-face/shared'
import {
  mergeAuctionAndTibiaProfile,
  type AuctionProfileSlice,
  type TibiaProfileSlice,
} from '../lib/mergeCharacterProfile'
import { refreshTibiaDataByCharacterName } from '../lib/tibiaDataSnapshot'

export type CompareSubjectCompletenessBreakdown = CharacterCompletenessInput & {
  ratio: number | null
}

export type CompareSubjectCompendium = {
  achievements: Set<string>
  quests: Set<string>
  bestiary: BestiaryProgress
  bosstiary: BosstiaryProgress
  displayName: string
  world: string | null
  completeness: CompareSubjectCompletenessBreakdown | null
}

export function parseCompareRouteSubject(raw: string): ParsedCompareSubjectId | null {
  return parseCompareSubjectId(raw)
}

async function characterNameForCompareSubject(
  db: Db,
  subject: ParsedCompareSubjectId,
): Promise<string | null> {
  if (subject.kind === 'character') {
    let cid: string
    try {
      cid = normalizeSnowflakeInput(subject.id)
    } catch {
      return null
    }
    const [row] = await db
      .select({ name: characters.name })
      .from(characters)
      .where(eq(characters.id, cid))
      .limit(1)
    return row?.name ?? null
  }
  const [row] = await db
    .select({ characterName: auction.characterName })
    .from(auction)
    .where(eq(auction.auctionId, subject.tibiaAuctionId))
    .limit(1)
  return row?.characterName ?? null
}

/** Refresh Tibia Data snapshot before compare (achievement points + unlocked titles for completeness). */
export async function refreshCompareSubjectTibiaData(
  db: Db,
  subject: ParsedCompareSubjectId,
): Promise<void> {
  const name = await characterNameForCompareSubject(db, subject)
  if (!name) return
  await refreshTibiaDataByCharacterName(db, name)
}

function completenessBreakdown(
  input: CharacterCompletenessInput,
): CompareSubjectCompletenessBreakdown | null {
  const ratio = characterCompleteness(input)
  if (ratio == null) return null
  return {
    bossPoints: input.bossPoints ?? null,
    charmPointsTotal: input.charmPointsTotal ?? null,
    achievementPoints: input.achievementPoints ?? null,
    unlockedTitles: input.unlockedTitles ?? null,
    ratio,
  }
}

async function mergedWorldForCharacter(
  db: Db,
  characterId: string,
): Promise<string | null> {
  const [ch] = await db
    .select({
      auctionId: characters.auctionId,
      characterDataId: characters.characterDataId,
    })
    .from(characters)
    .where(eq(characters.id, characterId))
    .limit(1)
  if (!ch) return null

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
    const [row] = await db
      .select()
      .from(characterData)
      .where(eq(characterData.id, ch.characterDataId))
      .limit(1)
    tibiaRow = row ?? null
  }

  const listingSlice: AuctionProfileSlice | null = listing
    ? {
        auctionEnd: listing.auctionEnd,
        world: listing.world,
        level: listing.level,
        vocation: listing.vocation,
        sex: listing.sex,
        achievementPoints: listing.achievementPoints,
      }
    : null
  const tibiaSlice: TibiaProfileSlice | null = tibiaRow
    ? {
        informationTimestamp: tibiaRow.informationTimestamp,
        world: tibiaRow.world,
        level: tibiaRow.level,
        vocation: tibiaRow.vocation,
        sex: tibiaRow.sex,
        achievementPoints: tibiaRow.achievementPoints,
      }
    : null

  return mergeAuctionAndTibiaProfile(listingSlice, tibiaSlice).world
}

async function mergedWorldForTibiaAuction(
  db: Db,
  tibiaAuctionId: number,
): Promise<string | null> {
  const [listing] = await db
    .select()
    .from(auction)
    .where(eq(auction.auctionId, tibiaAuctionId))
    .limit(1)
  if (!listing) return null

  const [linkedChar] = await db
    .select({ characterDataId: characters.characterDataId })
    .from(characters)
    .where(eq(characters.name, listing.characterName))
    .limit(1)

  let tibiaRow: typeof characterData.$inferSelect | null = null
  if (linkedChar?.characterDataId) {
    const [row] = await db
      .select()
      .from(characterData)
      .where(eq(characterData.id, linkedChar.characterDataId))
      .limit(1)
    tibiaRow = row ?? null
  }

  const listingSlice: AuctionProfileSlice = {
    auctionEnd: listing.auctionEnd,
    world: listing.world,
    level: listing.level,
    vocation: listing.vocation,
    sex: listing.sex,
    achievementPoints: listing.achievementPoints,
  }
  const tibiaSlice: TibiaProfileSlice | null = tibiaRow
    ? {
        informationTimestamp: tibiaRow.informationTimestamp,
        world: tibiaRow.world,
        level: tibiaRow.level,
        vocation: tibiaRow.vocation,
        sex: tibiaRow.sex,
        achievementPoints: tibiaRow.achievementPoints,
      }
    : null

  return mergeAuctionAndTibiaProfile(listingSlice, tibiaSlice).world
}

async function loadCompletenessForCharacter(
  db: Db,
  characterId: string,
): Promise<CompareSubjectCompletenessBreakdown | null> {
  const [ch] = await db
    .select({
      auctionId: characters.auctionId,
      characterDataId: characters.characterDataId,
    })
    .from(characters)
    .where(eq(characters.id, characterId))
    .limit(1)
  if (!ch) return null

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
    const [row] = await db
      .select()
      .from(characterData)
      .where(eq(characterData.id, ch.characterDataId))
      .limit(1)
    tibiaRow = row ?? null
  }

  const listingSlice: AuctionProfileSlice | null = listing
    ? {
        auctionEnd: listing.auctionEnd,
        world: listing.world,
        level: listing.level,
        vocation: listing.vocation,
        sex: listing.sex,
        achievementPoints: listing.achievementPoints,
      }
    : null
  const tibiaSlice: TibiaProfileSlice | null = tibiaRow
    ? {
        informationTimestamp: tibiaRow.informationTimestamp,
        world: tibiaRow.world,
        level: tibiaRow.level,
        vocation: tibiaRow.vocation,
        sex: tibiaRow.sex,
        achievementPoints: tibiaRow.achievementPoints,
      }
    : null

  const merged = mergeAuctionAndTibiaProfile(listingSlice, tibiaSlice)
  return completenessBreakdown({
    bossPoints: listing?.bossPoints ?? null,
    charmPointsTotal: listing?.charmPointsTotal ?? null,
    achievementPoints: merged.achievementPoints,
    unlockedTitles: tibiaRow?.unlockedTitles ?? null,
  })
}

async function loadCompletenessForTibiaAuction(
  db: Db,
  tibiaAuctionId: number,
): Promise<CompareSubjectCompletenessBreakdown | null> {
  const [listing] = await db
    .select()
    .from(auction)
    .where(eq(auction.auctionId, tibiaAuctionId))
    .limit(1)
  if (!listing) return null

  const [linkedChar] = await db
    .select({
      characterDataId: characters.characterDataId,
    })
    .from(characters)
    .where(eq(characters.name, listing.characterName))
    .limit(1)

  let tibiaRow: typeof characterData.$inferSelect | null = null
  if (linkedChar?.characterDataId) {
    const [row] = await db
      .select()
      .from(characterData)
      .where(eq(characterData.id, linkedChar.characterDataId))
      .limit(1)
    tibiaRow = row ?? null
  }

  const listingSlice: AuctionProfileSlice = {
    auctionEnd: listing.auctionEnd,
    world: listing.world,
    level: listing.level,
    vocation: listing.vocation,
    sex: listing.sex,
    achievementPoints: listing.achievementPoints,
  }
  const tibiaSlice: TibiaProfileSlice | null = tibiaRow
    ? {
        informationTimestamp: tibiaRow.informationTimestamp,
        world: tibiaRow.world,
        level: tibiaRow.level,
        vocation: tibiaRow.vocation,
        sex: tibiaRow.sex,
        achievementPoints: tibiaRow.achievementPoints,
      }
    : null

  const merged = mergeAuctionAndTibiaProfile(listingSlice, tibiaSlice)
  return completenessBreakdown({
    bossPoints: listing.bossPoints ?? null,
    charmPointsTotal: listing.charmPointsTotal ?? null,
    achievementPoints: merged.achievementPoints,
    unlockedTitles: tibiaRow?.unlockedTitles ?? null,
  })
}

export async function compareSubjectExists(
  db: Db,
  subject: ParsedCompareSubjectId,
): Promise<boolean> {
  if (subject.kind === 'character') {
    let cid: string
    try {
      cid = normalizeSnowflakeInput(subject.id)
    } catch {
      return false
    }
    const [row] = await db
      .select({ id: characters.id })
      .from(characters)
      .where(eq(characters.id, cid))
      .limit(1)
    return Boolean(row)
  }
  const [row] = await db
    .select({ id: auction.id })
    .from(auction)
    .where(eq(auction.auctionId, subject.tibiaAuctionId))
    .limit(1)
  return Boolean(row)
}

export async function loadCompareSubjectCompendium(
  db: Db,
  subject: ParsedCompareSubjectId,
): Promise<CompareSubjectCompendium | null> {
  if (subject.kind === 'character') {
    let cid: string
    try {
      cid = normalizeSnowflakeInput(subject.id)
    } catch {
      return null
    }
    const [row] = await db
      .select({ id: characters.id, name: characters.name })
      .from(characters)
      .where(eq(characters.id, cid))
      .limit(1)
    if (!row) return null
    const [achievements, quests, bestiary, bosstiary, completeness, world] = await Promise.all([
      getEffectiveAchievementIds(db, cid),
      getEffectiveQuestKeys(db, cid),
      getEffectiveBestiaryProgress(db, cid),
      getEffectiveBosstiaryProgress(db, cid),
      loadCompletenessForCharacter(db, cid),
      mergedWorldForCharacter(db, cid),
    ])
    return {
      achievements,
      quests,
      bestiary,
      bosstiary,
      displayName: row.name,
      world,
      completeness,
    }
  }

  const [row] = await db
    .select({ characterName: auction.characterName })
    .from(auction)
    .where(eq(auction.auctionId, subject.tibiaAuctionId))
    .limit(1)
  if (!row) return null
  const [achievements, quests, bestiary, bosstiary, completeness, world] = await Promise.all([
    getEffectiveAchievementIdsForTibiaAuction(db, subject.tibiaAuctionId),
    getEffectiveQuestKeysForTibiaAuction(db, subject.tibiaAuctionId),
    getEffectiveBestiaryProgressForTibiaAuction(db, subject.tibiaAuctionId),
    getEffectiveBosstiaryProgressForTibiaAuction(db, subject.tibiaAuctionId),
    loadCompletenessForTibiaAuction(db, subject.tibiaAuctionId),
    mergedWorldForTibiaAuction(db, subject.tibiaAuctionId),
  ])
  return {
    achievements,
    quests,
    bestiary,
    bosstiary,
    displayName: row.characterName,
    world,
    completeness,
  }
}
