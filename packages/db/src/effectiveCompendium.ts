import { and, eq } from 'drizzle-orm'
import type { BestiaryEntry, BestiaryProgress, BosstiaryProgress } from '@tibiagram/shared'
import {
  mergeBestiaryProgress,
  mergeBosstiaryProgress,
  normalizeBestiaryEntrySlug,
  normalizeBosstiaryEntrySlug,
} from '@tibiagram/shared'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import {
  auctions,
  characters,
  compendiumAchievements,
  compendiumBestiary,
  compendiumBosstiary,
  compendiumOwner,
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
      .select({ slug: compendiumAchievements.slug })
      .from(compendiumAchievements)
      .where(
        and(
          eq(compendiumAchievements.ownerKind, compendiumOwner.character),
          eq(compendiumAchievements.ownerId, characterId),
        ),
      ),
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
          .select({ slug: compendiumAchievements.slug })
          .from(compendiumAchievements)
          .innerJoin(auctions, eq(compendiumAchievements.ownerId, auctions.id))
          .where(
            and(
              eq(compendiumAchievements.ownerKind, compendiumOwner.auction),
              eq(auctions.auctionId, linkedAuctionId),
            ),
          )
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
        slug: compendiumBestiary.slug,
        step: compendiumBestiary.step,
        kills: compendiumBestiary.kills,
        masteryUnlocked: compendiumBestiary.masteryUnlocked,
        displayName: compendiumBestiary.displayName,
      })
      .from(compendiumBestiary)
      .where(
        and(
          eq(compendiumBestiary.ownerKind, compendiumOwner.character),
          eq(compendiumBestiary.ownerId, characterId),
        ),
      ),
  ])

  const linkedAuctionId = charRow[0]?.auctionId ?? null
  const auctionRows =
    linkedAuctionId != null
      ? await db
          .select({
            slug: compendiumBestiary.slug,
            step: compendiumBestiary.step,
            kills: compendiumBestiary.kills,
            masteryUnlocked: compendiumBestiary.masteryUnlocked,
            displayName: compendiumBestiary.displayName,
          })
          .from(compendiumBestiary)
          .innerJoin(auctions, eq(compendiumBestiary.ownerId, auctions.id))
          .where(
            and(
              eq(compendiumBestiary.ownerKind, compendiumOwner.auction),
              eq(auctions.auctionId, linkedAuctionId),
            ),
          )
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
        slug: compendiumBosstiary.slug,
        step: compendiumBosstiary.step,
        kills: compendiumBosstiary.kills,
        displayName: compendiumBosstiary.displayName,
      })
      .from(compendiumBosstiary)
      .where(
        and(
          eq(compendiumBosstiary.ownerKind, compendiumOwner.character),
          eq(compendiumBosstiary.ownerId, characterId),
        ),
      ),
  ])

  const linkedAuctionId = charRow[0]?.auctionId ?? null
  const auctionRows =
    linkedAuctionId != null
      ? await db
          .select({
            slug: compendiumBosstiary.slug,
            step: compendiumBosstiary.step,
            kills: compendiumBosstiary.kills,
            displayName: compendiumBosstiary.displayName,
          })
          .from(compendiumBosstiary)
          .innerJoin(auctions, eq(compendiumBosstiary.ownerId, auctions.id))
          .where(
            and(
              eq(compendiumBosstiary.ownerKind, compendiumOwner.auction),
              eq(auctions.auctionId, linkedAuctionId),
            ),
          )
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
