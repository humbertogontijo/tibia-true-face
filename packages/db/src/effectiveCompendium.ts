import { eq } from 'drizzle-orm'
import type { BestiaryEntry, BestiaryProgress, BosstiaryProgress } from '@tibiagram/shared'
import {
  mergeBestiaryProgress,
  mergeBosstiaryProgress,
  normalizeBestiaryEntrySlug,
  normalizeBosstiaryEntrySlug,
} from '@tibiagram/shared'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import {
  auctionAchievements,
  auctionBestiary,
  auctionBosstiary,
  auctions,
  characterAchievements,
  characterBestiary,
  characterBosstiary,
  characters,
} from './schema'
import * as schema from './schema'

type Db = PostgresJsDatabase<typeof schema>

/** Bazaar compendium slices are tied to `characters.auction_id`, not merged across name. */

export async function getEffectiveAchievementSlugs(
  db: Db,
  characterId: string,
): Promise<Set<string>> {
  const [fromInput, charRow] = await Promise.all([
    db
      .select({ slug: characterAchievements.slug })
      .from(characterAchievements)
      .where(eq(characterAchievements.characterId, characterId)),
    db
      .select({ auctionId: characters.auctionId })
      .from(characters)
      .where(eq(characters.id, characterId))
      .limit(1),
  ])

  const linkedAuctionId = charRow[0]?.auctionId ?? null
  const fromAuctions =
    linkedAuctionId != null
      ? await db
          .select({ slug: auctionAchievements.slug })
          .from(auctionAchievements)
          .innerJoin(auctions, eq(auctionAchievements.auctionRowId, auctions.id))
          .where(eq(auctions.auctionId, linkedAuctionId))
      : []

  return new Set(
    [...fromInput, ...fromAuctions].map((r) => r.slug).filter(Boolean),
  )
}

/** Effective bestiary: linked bazaar listing (`characters.auction_id`), then merge with user input. */
export async function getEffectiveBestiaryProgress(
  db: Db,
  characterId: string,
): Promise<BestiaryProgress> {
  const [charRow, inputRows] = await Promise.all([
    db
      .select({ auctionId: characters.auctionId })
      .from(characters)
      .where(eq(characters.id, characterId))
      .limit(1),
    db
      .select({
        slug: characterBestiary.slug,
        step: characterBestiary.step,
        kills: characterBestiary.kills,
        masteryUnlocked: characterBestiary.masteryUnlocked,
        displayName: characterBestiary.displayName,
      })
      .from(characterBestiary)
      .where(eq(characterBestiary.characterId, characterId)),
  ])

  const linkedAuctionId = charRow[0]?.auctionId ?? null
  const auctionRows =
    linkedAuctionId != null
      ? await db
          .select({
            slug: auctionBestiary.slug,
            step: auctionBestiary.step,
            kills: auctionBestiary.kills,
            masteryUnlocked: auctionBestiary.masteryUnlocked,
            displayName: auctionBestiary.displayName,
          })
          .from(auctionBestiary)
          .innerJoin(auctions, eq(auctionBestiary.auctionRowId, auctions.id))
          .where(eq(auctions.auctionId, linkedAuctionId))
      : []

  let acc: BestiaryProgress = { entries: [] }
  for (const r of auctionRows) {
    const e: BestiaryEntry = {
      slug: r.slug,
      step: r.step as BestiaryEntry['step'],
      kills: r.kills,
      name: r.displayName ?? '',
      masteryUnlocked: r.masteryUnlocked,
    }
    acc = mergeBestiaryProgress(acc, {
      entries: [{ ...e, slug: normalizeBestiaryEntrySlug(e) }],
    })
  }

  let inputAcc: BestiaryProgress = { entries: [] }
  for (const r of inputRows) {
    const e: BestiaryEntry = {
      slug: r.slug,
      step: r.step as BestiaryEntry['step'],
      kills: r.kills,
      name: r.displayName ?? '',
      masteryUnlocked: r.masteryUnlocked,
    }
    inputAcc = mergeBestiaryProgress(inputAcc, {
      entries: [{ ...e, slug: normalizeBestiaryEntrySlug(e) }],
    })
  }

  return mergeBestiaryProgress(acc, inputAcc)
}

export async function getEffectiveBosstiaryProgress(
  db: Db,
  characterId: string,
): Promise<BosstiaryProgress> {
  const [charRow, inputRows] = await Promise.all([
    db
      .select({ auctionId: characters.auctionId })
      .from(characters)
      .where(eq(characters.id, characterId))
      .limit(1),
    db
      .select({
        slug: characterBosstiary.slug,
        step: characterBosstiary.step,
        kills: characterBosstiary.kills,
        displayName: characterBosstiary.displayName,
      })
      .from(characterBosstiary)
      .where(eq(characterBosstiary.characterId, characterId)),
  ])

  const linkedAuctionId = charRow[0]?.auctionId ?? null
  const auctionRows =
    linkedAuctionId != null
      ? await db
          .select({
            slug: auctionBosstiary.slug,
            step: auctionBosstiary.step,
            kills: auctionBosstiary.kills,
            displayName: auctionBosstiary.displayName,
          })
          .from(auctionBosstiary)
          .innerJoin(auctions, eq(auctionBosstiary.auctionRowId, auctions.id))
          .where(eq(auctions.auctionId, linkedAuctionId))
      : []

  let acc: BosstiaryProgress = { entries: [] }
  for (const r of auctionRows) {
    const e = {
      slug: r.slug,
      step: r.step as BosstiaryProgress['entries'][0]['step'],
      kills: r.kills,
      name: r.displayName ?? '',
    }
    acc = mergeBosstiaryProgress(acc, {
      entries: [{ ...e, slug: normalizeBosstiaryEntrySlug(e) }],
    })
  }

  let inputAcc: BosstiaryProgress = { entries: [] }
  for (const r of inputRows) {
    const e = {
      slug: r.slug,
      step: r.step as BosstiaryProgress['entries'][0]['step'],
      kills: r.kills,
      name: r.displayName ?? '',
    }
    inputAcc = mergeBosstiaryProgress(inputAcc, {
      entries: [{ ...e, slug: normalizeBosstiaryEntrySlug(e) }],
    })
  }

  return mergeBosstiaryProgress(acc, inputAcc)
}
