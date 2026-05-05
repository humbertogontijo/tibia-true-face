import { asc, eq } from 'drizzle-orm'
import {
  auction,
  auctionMounts,
  auctionOutfits,
  auctionStoreItems,
  auctionStoreMounts,
  auctionStoreOutfits,
} from '@tibia-true-face/db/schema'
import type { BazaarOutfitEntry, BazaarStoreItemRow } from '@tibia-true-face/shared'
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
    items: listing.items,
    gemLesser: listing.gemLesser,
    gemRegular: listing.gemRegular,
    gemGreater: listing.gemGreater,
    greaterGems: listing.greaterGems,
  }
}

export async function loadAuctionListingCatalogExtras(
  auctionRowId: string,
): Promise<{
  outfits: BazaarOutfitEntry[]
  storeOutfits: BazaarOutfitEntry[]
  mounts: string[]
  storeMounts: string[]
  storeItems: BazaarStoreItemRow[]
}> {
  const [outfitRows, storeOutfitRows, mountRows, storeMountRows, storeItemRows] =
    await Promise.all([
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
        .select({ name: auctionStoreItems.name, amount: auctionStoreItems.amount })
        .from(auctionStoreItems)
        .where(eq(auctionStoreItems.auctionRowId, auctionRowId))
        .orderBy(asc(auctionStoreItems.name)),
    ])

  return {
    outfits: outfitRows.map((r) => ({ lookTypeId: r.lookTypeId, type: r.type })),
    storeOutfits: storeOutfitRows.map((r) => ({ lookTypeId: r.lookTypeId, type: r.type })),
    mounts: mountRows.map((r) => r.mountId),
    storeMounts: storeMountRows.map((r) => r.mountId),
    storeItems: storeItemRows.map((r) => ({ name: r.name, amount: r.amount })),
  }
}
