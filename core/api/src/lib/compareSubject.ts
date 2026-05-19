import { eq } from 'drizzle-orm'
import {
  getEffectiveAchievementSlugs,
  getEffectiveAchievementSlugsForTibiaAuction,
  getEffectiveBestiaryProgress,
  getEffectiveBestiaryProgressForTibiaAuction,
  getEffectiveBosstiaryProgress,
  getEffectiveBosstiaryProgressForTibiaAuction,
  getEffectiveQuestKeys,
  getEffectiveQuestKeysForTibiaAuction,
  type Db,
} from '@tibia-true-face/db'
import { auction, characters } from '@tibia-true-face/db/schema'
import {
  normalizeSnowflakeInput,
  parseCompareSubjectId,
  type ParsedCompareSubjectId,
} from '@tibia-true-face/shared'
import type { BestiaryProgress, BosstiaryProgress } from '@tibia-true-face/shared'

export type CompareSubjectCompendium = {
  achievements: Set<string>
  quests: Set<string>
  bestiary: BestiaryProgress
  bosstiary: BosstiaryProgress
  displayName: string
}

export function parseCompareRouteSubject(raw: string): ParsedCompareSubjectId | null {
  return parseCompareSubjectId(raw)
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
    const [achievements, quests, bestiary, bosstiary] = await Promise.all([
      getEffectiveAchievementSlugs(db, cid),
      getEffectiveQuestKeys(db, cid),
      getEffectiveBestiaryProgress(db, cid),
      getEffectiveBosstiaryProgress(db, cid),
    ])
    return {
      achievements,
      quests,
      bestiary,
      bosstiary,
      displayName: row.name,
    }
  }

  const [row] = await db
    .select({ characterName: auction.characterName })
    .from(auction)
    .where(eq(auction.auctionId, subject.tibiaAuctionId))
    .limit(1)
  if (!row) return null
  const [achievements, quests, bestiary, bosstiary] = await Promise.all([
    getEffectiveAchievementSlugsForTibiaAuction(db, subject.tibiaAuctionId),
    getEffectiveQuestKeysForTibiaAuction(db, subject.tibiaAuctionId),
    getEffectiveBestiaryProgressForTibiaAuction(db, subject.tibiaAuctionId),
    getEffectiveBosstiaryProgressForTibiaAuction(db, subject.tibiaAuctionId),
  ])
  return {
    achievements,
    quests,
    bestiary,
    bosstiary,
    displayName: row.characterName,
  }
}
