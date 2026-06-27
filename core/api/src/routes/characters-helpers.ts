import { asc, eq } from 'drizzle-orm'
import {
  auction,
  auctionFeaturedItems,
  auctionItems,
  auctionMounts,
  auctionOutfits,
  auctionStoreItems,
  auctionStoreMounts,
  auctionStoreOutfits,
} from '@tibia-true-face/db/schema'
import type { BazaarOutfitEntry, BazaarItemRow, BazaarStoreItemRow } from '@tibia-true-face/shared'
import { mergeBazaarItemRows, sortBazaarItemRows } from '@tibia-true-face/shared'
import { lookupWorldMetaByAuctionWorld } from '@tibia-true-face/tibia-data'
import { db } from '../lib/db'

/**
 * Listing snapshot columns live on `auction`, not on `characters`. Expose them on GET
 * `/characters/:id` so profile/modal parity with bazaar list cards (skills, point tallies, etc.).
 */
export function auctionListingFieldsForPublicResponse(
  listing: typeof auction.$inferSelect | null,
): Record<string, unknown> {
  if (!listing) return {}
  const worldMeta = lookupWorldMetaByAuctionWorld(listing.world)
  const battleyeDate = worldMeta?.battleyeDate ?? null
  const transferType = worldMeta?.transferType ?? null
  const transfer =
    transferType != null ? (transferType === 'regular' ? true : false) : null
  return {
    skills: listing.skills,
    bossPoints: listing.bossPoints,
    huntingTaskPoints: listing.huntingTaskPoints,
    battleyeDate,
    transferType,
    transfer,
    charmExpansion: listing.charmExpansion,
    charmPointsTotal: listing.charmPointsTotal,
    hirelingCount: listing.hirelingCount,
    hirelingJobs: listing.hirelingJobs,
    hirelingOutfits: listing.hirelingOutfits,
    huntingSlot: listing.huntingSlot,
    preySlot: listing.preySlot,
    animusMasteries: listing.animusMasteries,
    imbuements: listing.imbuements,
    quests: listing.quests,
    gemLesser: listing.gemLesser,
    gemRegular: listing.gemRegular,
    gemGreater: listing.gemGreater,
    greaterGems: listing.greaterGems,
  }
}

export async function loadAuctionListingCatalogExtras(
  auctionRowId: string,
): Promise<{
  featuredItems: string[]
  items: BazaarItemRow[]
  outfits: BazaarOutfitEntry[]
  storeOutfits: BazaarOutfitEntry[]
  mounts: string[]
  storeMounts: string[]
  storeItems: BazaarStoreItemRow[]
}> {
  const [listingRow, featuredItemRows, itemRows, outfitRows, storeOutfitRows, mountRows, storeMountRows, storeItemRows] =
    await Promise.all([
      db
        .select({ itemsJson: auction.items })
        .from(auction)
        .where(eq(auction.id, auctionRowId))
        .limit(1)
        .then((rows) => rows[0] ?? null),
      db
        .select({ itemKey: auctionFeaturedItems.itemKey })
        .from(auctionFeaturedItems)
        .where(eq(auctionFeaturedItems.auctionRowId, auctionRowId))
        .orderBy(asc(auctionFeaturedItems.itemKey)),
      db
        .select({ itemKey: auctionItems.itemKey, amount: auctionItems.amount })
        .from(auctionItems)
        .where(eq(auctionItems.auctionRowId, auctionRowId))
        .orderBy(asc(auctionItems.itemKey)),
      db
        .select({ lookTypeId: auctionOutfits.lookTypeId, type: auctionOutfits.type })
        .from(auctionOutfits)
        .where(eq(auctionOutfits.auctionRowId, auctionRowId))
        .orderBy(asc(auctionOutfits.lookTypeId), asc(auctionOutfits.type)),
      db
        .select({ lookTypeId: auctionStoreOutfits.lookTypeId, type: auctionStoreOutfits.type })
        .from(auctionStoreOutfits)
        .where(eq(auctionStoreOutfits.auctionRowId, auctionRowId))
        .orderBy(asc(auctionStoreOutfits.lookTypeId), asc(auctionStoreOutfits.type)),
      db
        .select({ mountId: auctionMounts.mountId })
        .from(auctionMounts)
        .where(eq(auctionMounts.auctionRowId, auctionRowId))
        .orderBy(asc(auctionMounts.mountId)),
      db
        .select({ mountId: auctionStoreMounts.mountId })
        .from(auctionStoreMounts)
        .where(eq(auctionStoreMounts.auctionRowId, auctionRowId))
        .orderBy(asc(auctionStoreMounts.mountId)),
      db
        .select({ itemKey: auctionStoreItems.itemKey, amount: auctionStoreItems.amount })
        .from(auctionStoreItems)
        .where(eq(auctionStoreItems.auctionRowId, auctionRowId))
        .orderBy(asc(auctionStoreItems.itemKey)),
    ])

  const items = sortBazaarItemRows(
    mergeBazaarItemRows(
      itemRows.map((r) => ({ itemKey: r.itemKey, amount: r.amount })),
      listingRow?.itemsJson ?? null,
    ),
  )

  return {
    featuredItems: featuredItemRows.map((r) => r.itemKey).slice(0, 4),
    items,
    outfits: outfitRows.map((r) => ({ lookTypeId: r.lookTypeId, type: r.type })),
    storeOutfits: storeOutfitRows.map((r) => ({ lookTypeId: r.lookTypeId, type: r.type })),
    mounts: mountRows.map((r) => r.mountId),
    storeMounts: storeMountRows.map((r) => r.mountId),
    storeItems: sortBazaarItemRows(
      storeItemRows.map((r) => ({ itemKey: r.itemKey, amount: r.amount })),
    ),
  }
}
