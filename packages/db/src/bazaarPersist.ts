import { eq } from 'drizzle-orm'
import {
  parsedAuctionToAuctionScalarColumns,
  type AuctionListBlock,
  type ParsedBazaarAuction,
} from '@tibiagram/tibia-official'
import {
  CHARACTER_PROVENANCE,
  mergeCharacterProvenance,
  normalizeCharacterName,
  shouldApplyBazaarProfileFromAuctionEnd,
} from '@tibiagram/shared'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { replaceAuctionRelationsFromParsed } from './auctionSnapshot'
import { auctions, characters } from './schema'
import * as schema from './schema'

type Db = PostgresJsDatabase<typeof schema>

export async function upsertFromBazaarAuction(
  db: Db,
  parsed: ParsedBazaarAuction,
  options?: { htmlSha256?: string | null },
) {
  const name = normalizeCharacterName(parsed.nickname)

  const [existing] = await db
    .select()
    .from(characters)
    .where(eq(characters.name, name))
    .limit(1)

  const prov = mergeCharacterProvenance(
    existing?.provenance,
    CHARACTER_PROVENANCE.bazaar,
  )

  let primaryAuctionEnd: Date | null | undefined
  if (existing?.auctionId != null) {
    const [row] = await db
      .select({ auctionEnd: auctions.auctionEnd })
      .from(auctions)
      .where(eq(auctions.auctionId, existing.auctionId))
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

  /** Must not set `characters.auction_id` until the `auctions` row exists (FK). */
  const charPatchBase = {
    provenance: prov,
    sourceUpdatedAt: now,
    updatedAt: now,
  }

  let char: typeof existing
  if (!existing) {
    const [inserted] = await db
      .insert(characters)
      .values({
        name,
        ...charPatchBase,
        auctionId: null,
      })
      .returning()
    char = inserted
  } else {
    const [updated] = await db
      .update(characters)
      .set(charPatchBase)
      .where(eq(characters.id, existing.id))
      .returning()
    char = updated
  }

  const characterId = char!.id

  await db
    .insert(auctions)
    .values({
      auctionId: parsed.auctionId,
      characterName: name,
      bidValue: parsed.bidValue,
      hasBeenBidded: parsed.hasBeenBidded,
      auctionEnd,
      scrapedAt: now,
      createdAt: now,
      updatedAt: now,
      ...scalar,
      ...(htmlSha != null && htmlSha !== '' ? { htmlSha256: htmlSha } : {}),
    })
    .onConflictDoUpdate({
      target: [auctions.auctionId],
      set: {
        characterName: name,
        bidValue: parsed.bidValue,
        hasBeenBidded: parsed.hasBeenBidded,
        auctionEnd,
        scrapedAt: now,
        updatedAt: now,
        ...scalar,
        ...(htmlSha != null && htmlSha !== '' ? { htmlSha256: htmlSha } : {}),
      },
    })

  const [auctionRow] = await db
    .select({ id: auctions.id })
    .from(auctions)
    .where(eq(auctions.auctionId, parsed.auctionId))
    .limit(1)

  if (!auctionRow) throw new Error('upsertFromBazaarAuction: missing auction row')

  if (applyProfile) {
    const [withAuction] = await db
      .update(characters)
      .set({ auctionId: parsed.auctionId, updatedAt: now })
      .where(eq(characters.id, characterId))
      .returning()
    char = withAuction
  }

  await replaceAuctionRelationsFromParsed(db, auctionRow.id, parsed)

  const [out] = await db
    .select()
    .from(characters)
    .where(eq(characters.id, characterId))
    .limit(1)

  return out!
}

/** Applies list-page bid snapshots to existing auction rows (no full parse). */
export async function updateAuctionsFromListBlocks(
  db: Db,
  blocks: AuctionListBlock[],
) {
  if (blocks.length === 0) return
  const now = new Date()
  for (const b of blocks) {
    await db
      .update(auctions)
      .set({
        bidValue: b.bidValue,
        hasBeenBidded: b.hasBeenBidded,
        updatedAt: now,
      })
      .where(eq(auctions.auctionId, b.id))
  }
}
