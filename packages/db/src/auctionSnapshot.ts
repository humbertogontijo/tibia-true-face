import { and, eq } from 'drizzle-orm'
import type { ParsedBazaarAuction } from '@tibia-true-face/tibia-official'
import {
  dedupeCompendiumAchievementIds,
  mergeBestiaryProgress,
  mergeBosstiaryProgress,
  normalizeBestiaryEntrySlug,
  normalizeBosstiaryEntrySlug,
} from '@tibia-true-face/shared'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import {
  auctionFeaturedItems,
  auctionItems,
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

/** Sum amounts when the same trade item key appears more than once (multi-page scrape overlap). */
function dedupeTradeItems(
  rows: readonly { itemKey: string; amount: number }[],
): { itemKey: string; amount: number }[] {
  const byKey = new Map<string, number>()
  for (const r of rows) {
    byKey.set(r.itemKey, (byKey.get(r.itemKey) ?? 0) + r.amount)
  }
  return [...byKey.entries()].map(([itemKey, amount]) => ({ itemKey, amount }))
}

/** @deprecated Featured slots are unique keys only. */
function dedupeItemKeys(keys: readonly string[]): string[] {
  return [...new Set(keys.map((s) => s.trim()).filter(Boolean))]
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

/** Replace all auction-scoped relation rows from one Tibia listing parse. */
export async function replaceAuctionRelationsFromParsed(
  db: Db,
  auctionRowId: string,
  parsed: ParsedBazaarAuction,
) {
  await db.transaction(async (tx) => {
    await replaceAuctionRelationsInTx(tx, auctionRowId, parsed)
  })
}

export async function replaceAuctionRelationsInTx(
  tx: Parameters<Parameters<Db['transaction']>[0]>[0],
  auctionRowId: string,
  parsed: ParsedBazaarAuction,
) {
  const owner = compendiumOwner.auction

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
    await tx.delete(auctionItems).where(eq(auctionItems.auctionRowId, auctionRowId))

    const ach = dedupeCompendiumAchievementIds(parsed.achievements)
    if (ach.length) {
      await tx.insert(compendiumAchievements).values(
        ach.map((achievementId) => ({ ownerKind: owner, ownerId: auctionRowId, achievementId })),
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
      })
    }

    for (const row of dedupeTradeItems(parsed.storeItems)) {
      await tx.insert(auctionStoreItems).values({
        auctionRowId,
        itemKey: row.itemKey,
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

    for (const itemKey of dedupeItemKeys(parsed.featuredItems ?? [])) {
      await tx.insert(auctionFeaturedItems).values({ auctionRowId, itemKey })
    }

    for (const row of dedupeTradeItems(parsed.items ?? [])) {
      await tx.insert(auctionItems).values({
        auctionRowId,
        itemKey: row.itemKey,
        amount: row.amount,
      })
    }
}
