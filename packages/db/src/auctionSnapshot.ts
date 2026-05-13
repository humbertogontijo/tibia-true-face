import { and, eq } from 'drizzle-orm'
import type { ParsedBazaarAuction } from '@tibia-true-face/tibia-official'
import {
  dedupeCompendiumAchievementSlugs,
  mergeBestiaryProgress,
  mergeBosstiaryProgress,
  normalizeBestiaryEntrySlug,
  normalizeBosstiaryEntrySlug,
} from '@tibia-true-face/shared'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import {
  auctionFeaturedItems,
  auctionMounts,
  auctionOutfits,
  auctionQuests,
  auctionStoreItems,
  auctionStoreMounts,
  auctionStoreOutfits,
  compendiumAchievements,
  compendiumBestiary,
  compendiumBosstiary,
  compendiumOwner,
} from './schema'
import * as schema from './schema'

type Db = PostgresJsDatabase<typeof schema>

/** Sum amounts when the same store item name appears more than once (multi-page scrape overlap). */
function dedupeStoreItems(
  rows: readonly { name: string; amount: number }[],
): { name: string; amount: number }[] {
  const byName = new Map<string, number>()
  for (const r of rows) {
    byName.set(r.name, (byName.get(r.name) ?? 0) + r.amount)
  }
  return [...byName.entries()].map(([name, amount]) => ({ name, amount }))
}

function dedupeOutfits<T extends { lookTypeId: string; type: number }>(rows: readonly T[]): T[] {
  const seen = new Set<string>()
  const out: T[] = []
  for (const r of rows) {
    const k = `${r.lookTypeId}\0${r.type}`
    if (seen.has(k)) continue
    seen.add(k)
    out.push(r)
  }
  return out
}

function dedupeMountIds(ids: readonly string[]): string[] {
  return [...new Set(ids.map((s) => s.trim()).filter(Boolean))]
}

function dedupeQuestKeys(keys: readonly string[]): string[] {
  return [...new Set(keys.map((s) => s.trim()).filter(Boolean))]
}

function dedupeItemKeys(keys: readonly string[]): string[] {
  return [...new Set(keys.map((s) => s.trim()).filter(Boolean))]
}

/** Replace all auction-scoped relation rows from one Tibia listing parse. */
export async function replaceAuctionRelationsFromParsed(
  db: Db,
  auctionRowId: string,
  parsed: ParsedBazaarAuction,
) {
  const owner = compendiumOwner.auction

  await db.transaction(async (tx) => {
    await tx
      .delete(compendiumAchievements)
      .where(
        and(
          eq(compendiumAchievements.ownerKind, owner),
          eq(compendiumAchievements.ownerId, auctionRowId),
        ),
      )
    await tx
      .delete(compendiumBestiary)
      .where(
        and(
          eq(compendiumBestiary.ownerKind, owner),
          eq(compendiumBestiary.ownerId, auctionRowId),
        ),
      )
    await tx
      .delete(compendiumBosstiary)
      .where(
        and(
          eq(compendiumBosstiary.ownerKind, owner),
          eq(compendiumBosstiary.ownerId, auctionRowId),
        ),
      )
    await tx.delete(auctionStoreItems).where(eq(auctionStoreItems.auctionRowId, auctionRowId))
    await tx.delete(auctionOutfits).where(eq(auctionOutfits.auctionRowId, auctionRowId))
    await tx.delete(auctionStoreOutfits).where(eq(auctionStoreOutfits.auctionRowId, auctionRowId))
    await tx.delete(auctionMounts).where(eq(auctionMounts.auctionRowId, auctionRowId))
    await tx.delete(auctionStoreMounts).where(eq(auctionStoreMounts.auctionRowId, auctionRowId))
    await tx.delete(auctionQuests).where(eq(auctionQuests.auctionRowId, auctionRowId))
    await tx.delete(auctionFeaturedItems).where(eq(auctionFeaturedItems.auctionRowId, auctionRowId))

    const ach = dedupeCompendiumAchievementSlugs(parsed.achievements)
    if (ach.length) {
      await tx.insert(compendiumAchievements).values(
        ach.map((slug) => ({ ownerKind: owner, ownerId: auctionRowId, slug })),
      )
    }

    const bestiaryDeduped = mergeBestiaryProgress(null, parsed.bestiary)
    for (const e of bestiaryDeduped.entries) {
      await tx.insert(compendiumBestiary).values({
        ownerKind: owner,
        ownerId: auctionRowId,
        slug: normalizeBestiaryEntrySlug(e),
        step: e.step,
        kills: e.kills,
        masteryUnlocked: e.masteryUnlocked,
        displayName: e.name,
      })
    }

    const bosstiaryDeduped = mergeBosstiaryProgress(null, parsed.bosstiary)
    for (const e of bosstiaryDeduped.entries) {
      await tx.insert(compendiumBosstiary).values({
        ownerKind: owner,
        ownerId: auctionRowId,
        slug: normalizeBosstiaryEntrySlug(e),
        step: e.step,
        kills: e.kills,
        displayName: e.name,
      })
    }

    for (const row of dedupeStoreItems(parsed.storeItems)) {
      await tx.insert(auctionStoreItems).values({
        auctionRowId,
        name: row.name,
        amount: row.amount,
      })
    }

    for (const o of dedupeOutfits(parsed.outfits)) {
      await tx.insert(auctionOutfits).values({
        auctionRowId,
        lookTypeId: o.lookTypeId,
        type: o.type,
      })
    }

    for (const o of dedupeOutfits(parsed.storeOutfits)) {
      await tx.insert(auctionStoreOutfits).values({
        auctionRowId,
        lookTypeId: o.lookTypeId,
        type: o.type,
      })
    }

    for (const mountId of dedupeMountIds(parsed.mounts)) {
      await tx.insert(auctionMounts).values({ auctionRowId, mountId })
    }

    for (const mountId of dedupeMountIds(parsed.storeMounts)) {
      await tx.insert(auctionStoreMounts).values({ auctionRowId, mountId })
    }

    for (const questKey of dedupeQuestKeys(parsed.quests ?? [])) {
      await tx.insert(auctionQuests).values({ auctionRowId, questKey })
    }

    for (const itemKey of dedupeItemKeys(parsed.items ?? [])) {
      await tx.insert(auctionFeaturedItems).values({ auctionRowId, itemKey })
    }
  })
}
