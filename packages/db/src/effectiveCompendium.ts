import { and, eq } from 'drizzle-orm'
import type { BestiaryEntry, BestiaryProgress, BosstiaryProgress } from '@tibia-true-face/shared'
import {
  mergeBestiaryProgress,
  mergeBosstiaryProgress,
  normalizeBestiaryEntrySlug,
  normalizeBosstiaryEntrySlug,
} from '@tibia-true-face/shared'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import {
  auction,
  auctionQuests,
  characters,
  compendiumAchievements,
  compendiumBestiary,
  compendiumBosstiary,
  compendiumOwner,
} from './schema'
import * as schema from './schema'

type Db = PostgresJsDatabase<typeof schema>

/** Auction compendium slices are tied to `characters.auction_id`, not merged across name. */

async function auctionRowIdForTibiaAuctionId(
  db: Db,
  tibiaAuctionId: number,
): Promise<string | null> {
  const [row] = await db
    .select({ id: auction.id })
    .from(auction)
    .where(eq(auction.auctionId, tibiaAuctionId))
    .limit(1)
  return row?.id ?? null
}

export async function getEffectiveAchievementSlugsForTibiaAuction(
  db: Db,
  tibiaAuctionId: number,
): Promise<Set<string>> {
  const auctionRowId = await auctionRowIdForTibiaAuctionId(db, tibiaAuctionId)
  if (!auctionRowId) return new Set()
  const rows = await db
    .select({ slug: compendiumAchievements.slug })
    .from(compendiumAchievements)
    .where(
      and(
        eq(compendiumAchievements.ownerKind, compendiumOwner.auction),
        eq(compendiumAchievements.ownerId, auctionRowId),
      ),
    )
  return new Set(rows.map((r) => r.slug).filter(Boolean))
}

export async function getEffectiveQuestKeysForTibiaAuction(
  db: Db,
  tibiaAuctionId: number,
): Promise<Set<string>> {
  const [auctionRow] = await db
    .select({ id: auction.id, quests: auction.quests })
    .from(auction)
    .where(eq(auction.auctionId, tibiaAuctionId))
    .limit(1)
  if (!auctionRow) return new Set()

  const keys = new Set<string>()
  const fromJson = Array.isArray(auctionRow.quests)
    ? auctionRow.quests.filter((q): q is string => typeof q === 'string' && q.trim() !== '')
    : []
  for (const k of fromJson) keys.add(k.trim())

  const junctionRows = await db
    .select({ questKey: auctionQuests.questKey })
    .from(auctionQuests)
    .where(eq(auctionQuests.auctionRowId, auctionRow.id))

  for (const r of junctionRows) {
    const k = r.questKey?.trim()
    if (k) keys.add(k)
  }

  return keys
}

export async function getEffectiveBestiaryProgressForTibiaAuction(
  db: Db,
  tibiaAuctionId: number,
): Promise<BestiaryProgress> {
  const auctionRowId = await auctionRowIdForTibiaAuctionId(db, tibiaAuctionId)
  if (!auctionRowId) return { entries: [] }

  const auctionRows = await db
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
        eq(compendiumBestiary.ownerKind, compendiumOwner.auction),
        eq(compendiumBestiary.ownerId, auctionRowId),
      ),
    )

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
  return acc
}

export async function getEffectiveBosstiaryProgressForTibiaAuction(
  db: Db,
  tibiaAuctionId: number,
): Promise<BosstiaryProgress> {
  const auctionRowId = await auctionRowIdForTibiaAuctionId(db, tibiaAuctionId)
  if (!auctionRowId) return { entries: [] }

  const auctionRows = await db
    .select({
      slug: compendiumBosstiary.slug,
      step: compendiumBosstiary.step,
      kills: compendiumBosstiary.kills,
      displayName: compendiumBosstiary.displayName,
    })
    .from(compendiumBosstiary)
    .where(
      and(
        eq(compendiumBosstiary.ownerKind, compendiumOwner.auction),
        eq(compendiumBosstiary.ownerId, auctionRowId),
      ),
    )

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
  return acc
}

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
          .innerJoin(auction, eq(compendiumAchievements.ownerId, auction.id))
          .where(
            and(
              eq(compendiumAchievements.ownerKind, compendiumOwner.auction),
              eq(auction.auctionId, linkedAuctionId),
            ),
          )
      : []

  return new Set(
    [...fromInput, ...fromAuctions].map((r) => r.slug).filter(Boolean),
  )
}

/** Quest lines from the linked bazaar listing (`auction.quests` JSON ∪ `auction_quests` rows). */
export async function getEffectiveQuestKeys(
  db: Db,
  characterId: string,
): Promise<Set<string>> {
  const [charRow] = await db
    .select({ auctionId: characters.auctionId })
    .from(characters)
    .where(eq(characters.id, characterId))
    .limit(1)

  const linkedAuctionId = charRow?.auctionId ?? null
  if (linkedAuctionId == null) return new Set()

  const [auctionRow] = await db
    .select({ id: auction.id, quests: auction.quests })
    .from(auction)
    .where(eq(auction.auctionId, linkedAuctionId))
    .limit(1)

  if (!auctionRow) return new Set()

  const keys = new Set<string>()
  const fromJson = Array.isArray(auctionRow.quests)
    ? auctionRow.quests.filter((q): q is string => typeof q === 'string' && q.trim() !== '')
    : []
  for (const k of fromJson) keys.add(k.trim())

  const junctionRows = await db
    .select({ questKey: auctionQuests.questKey })
    .from(auctionQuests)
    .where(eq(auctionQuests.auctionRowId, auctionRow.id))

  for (const r of junctionRows) {
    const k = r.questKey?.trim()
    if (k) keys.add(k)
  }

  return keys
}

/** Effective bestiary: linked auction listing (`characters.auction_id`), then merge with user input. */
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
          .innerJoin(auction, eq(compendiumBestiary.ownerId, auction.id))
          .where(
            and(
              eq(compendiumBestiary.ownerKind, compendiumOwner.auction),
              eq(auction.auctionId, linkedAuctionId),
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

/** Slugs stored on the linked bazaar listing (`owner_kind = auction`) for this character. */
export async function getLinkedAuctionCompendiumSlugSets(
  db: Db,
  characterId: string,
): Promise<{
  achievements: string[]
  bestiary: string[]
  bosstiary: string[]
}> {
  const [charRow] = await db
    .select({ auctionId: characters.auctionId })
    .from(characters)
    .where(eq(characters.id, characterId))
    .limit(1)
  const linkedAuctionId = charRow?.auctionId ?? null
  if (linkedAuctionId == null) {
    return { achievements: [], bestiary: [], bosstiary: [] }
  }

  const [achRows, bestRows, bossRows] = await Promise.all([
    db
      .select({ slug: compendiumAchievements.slug })
      .from(compendiumAchievements)
      .innerJoin(auction, eq(compendiumAchievements.ownerId, auction.id))
      .where(
        and(
          eq(compendiumAchievements.ownerKind, compendiumOwner.auction),
          eq(auction.auctionId, linkedAuctionId),
        ),
      ),
    db
      .select({ slug: compendiumBestiary.slug })
      .from(compendiumBestiary)
      .innerJoin(auction, eq(compendiumBestiary.ownerId, auction.id))
      .where(
        and(
          eq(compendiumBestiary.ownerKind, compendiumOwner.auction),
          eq(auction.auctionId, linkedAuctionId),
        ),
      ),
    db
      .select({ slug: compendiumBosstiary.slug })
      .from(compendiumBosstiary)
      .innerJoin(auction, eq(compendiumBosstiary.ownerId, auction.id))
      .where(
        and(
          eq(compendiumBosstiary.ownerKind, compendiumOwner.auction),
          eq(auction.auctionId, linkedAuctionId),
        ),
      ),
  ])

  const uniqSortSlugs = (slugs: string[]) =>
    [...new Set(slugs.filter(Boolean))].sort((a, b) => a.localeCompare(b))

  return {
    achievements: uniqSortSlugs(achRows.map((r) => r.slug)),
    bestiary: uniqSortSlugs(
      bestRows.map((r) =>
        normalizeBestiaryEntrySlug({
          slug: r.slug ?? '',
          step: 0,
          kills: 0,
          name: '',
          masteryUnlocked: false,
        }),
      ),
    ),
    bosstiary: uniqSortSlugs(
      bossRows.map((r) =>
        normalizeBosstiaryEntrySlug({
          slug: r.slug ?? '',
          step: 0,
          kills: 0,
          name: '',
        }),
      ),
    ),
  }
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
          .innerJoin(auction, eq(compendiumBosstiary.ownerId, auction.id))
          .where(
            and(
              eq(compendiumBosstiary.ownerKind, compendiumOwner.auction),
              eq(auction.auctionId, linkedAuctionId),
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
