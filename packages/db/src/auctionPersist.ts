import { eq, inArray } from 'drizzle-orm'
import {
  parsedAuctionToAuctionScalarColumns,
  type AuctionListBlock,
  type ParsedBazaarAuction,
} from '@tibia-true-face/tibia-official'
import {
  CHARACTER_PROVENANCE,
  mergeCharacterProvenance,
  normalizeCharacterName,
  shouldApplyBazaarProfileFromAuctionEnd,
} from '@tibia-true-face/shared'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import {
  replaceAuctionRelationsInTx,
} from './auctionSnapshot'
import { auction, characters } from './schema'
import * as schema from './schema'

type Db = PostgresJsDatabase<typeof schema>

export async function upsertFromAuction(
  db: Db,
  parsed: ParsedBazaarAuction,
  options?: { htmlSha256?: string | null },
) {
  return db.transaction(async (tx) => {
    const name = normalizeCharacterName(parsed.nickname)

    const [existing] = await tx
      .select()
      .from(characters)
      .where(eq(characters.name, name))
      .limit(1)

    const prov = mergeCharacterProvenance(
      existing?.provenance,
      CHARACTER_PROVENANCE.auction,
    )

    let primaryAuctionEnd: Date | null | undefined
    if (existing?.auctionId != null) {
      const [row] = await tx
        .select({ auctionEnd: auction.auctionEnd })
        .from(auction)
        .where(eq(auction.auctionId, existing.auctionId))
        .limit(1)
      primaryAuctionEnd = row?.auctionEnd ?? null
    }

    const applyProfile = existing
      ? shouldApplyBazaarProfileFromAuctionEnd({
          incomingAuctionEndUnixSec: parsed.auctionEnd,
          storedProfileAuctionEnd: primaryAuctionEnd,
        })
      : true

    const scalar = parsedAuctionToAuctionScalarColumns(parsed)
    const auctionEnd = new Date(parsed.auctionEnd * 1000)
    const now = new Date()
    const htmlSha = options?.htmlSha256

    const charPatchBase = {
      provenance: prov,
      sourceUpdatedAt: now,
      updatedAt: now,
    }

    let char: typeof existing
    if (!existing) {
      const [inserted] = await tx
        .insert(characters)
        .values({
          name,
          ...charPatchBase,
          auctionId: null,
        })
        .returning()
      char = inserted
    } else {
      const [updated] = await tx
        .update(characters)
        .set(charPatchBase)
        .where(eq(characters.id, existing.id))
        .returning()
      char = updated
    }

    const characterId = char!.id

    await tx
      .insert(auction)
      .values({
        auctionId: parsed.auctionId,
        characterName: name,
        bidValue: parsed.bidValue,
        hasBeenBidded: parsed.hasBeenBidded,
        auctionEnd,
        createdAt: now,
        updatedAt: now,
        ...scalar,
        ...(htmlSha != null && htmlSha !== '' ? { htmlSha256: htmlSha } : {}),
      })
      .onConflictDoUpdate({
        target: [auction.auctionId],
        set: {
          characterName: name,
          bidValue: parsed.bidValue,
          hasBeenBidded: parsed.hasBeenBidded,
          auctionEnd,
          updatedAt: now,
          ...scalar,
          ...(htmlSha != null && htmlSha !== '' ? { htmlSha256: htmlSha } : {}),
        },
      })

    const [auctionRow] = await tx
      .select({ id: auction.id })
      .from(auction)
      .where(eq(auction.auctionId, parsed.auctionId))
      .limit(1)

    if (!auctionRow) throw new Error('upsertFromAuction: missing auction row')

    if (applyProfile) {
      const [withAuction] = await tx
        .update(characters)
        .set({ auctionId: parsed.auctionId, updatedAt: now })
        .where(eq(characters.id, characterId))
        .returning()
      char = withAuction
    }

    await replaceAuctionRelationsInTx(tx, auctionRow.id, parsed)

    const [out] = await tx
      .select()
      .from(characters)
      .where(eq(characters.id, characterId))
      .limit(1)

    return out!
  })
}

/** Auction ids from a list page that have no `auction` row yet (exevo `newAuctionIds`). */
export async function auctionIdsNotYetInDb(db: Db, ids: number[]): Promise<number[]> {
  if (ids.length === 0) return []
  const unique = [...new Set(ids)]
  const rows = await db
    .select({ auctionId: auction.auctionId })
    .from(auction)
    .where(inArray(auction.auctionId, unique))
  const have = new Set(rows.map((r) => r.auctionId))
  return unique.filter((id) => !have.has(id))
}

/** Existing auctions whose `items` jsonb still stores legacy string keys (no stack amounts). */
export async function auctionIdsWithLegacyItemsJson(
  db: Db,
  ids: number[],
): Promise<number[]> {
  if (ids.length === 0) return []
  const unique = [...new Set(ids)]
  const rows = await db
    .select({ auctionId: auction.auctionId, items: auction.items })
    .from(auction)
    .where(inArray(auction.auctionId, unique))

  return rows
    .filter((row) => {
      const items = row.items
      if (!items?.length) return true
      return items.some((entry) => typeof entry === 'string')
    })
    .map((row) => row.auctionId)
}

/** Applies list-page bid snapshots to existing auction rows (no full parse). */
export async function updateAuctionsFromListBlocks(
  db: Db,
  blocks: AuctionListBlock[],
) {
  if (blocks.length === 0) return
  const now = new Date()
  if (blocks.length === 1) {
    const b = blocks[0]!
    await db
      .update(auction)
      .set({ bidValue: b.bidValue, hasBeenBidded: b.hasBeenBidded, updatedAt: now })
      .where(eq(auction.auctionId, b.id))
    return
  }
  for (const b of blocks) {
    await db
      .update(auction)
      .set({
        bidValue: b.bidValue,
        hasBeenBidded: b.hasBeenBidded,
        updatedAt: now,
      })
      .where(eq(auction.auctionId, b.id))
  }
}
