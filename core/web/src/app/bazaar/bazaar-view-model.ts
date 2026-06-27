import type { CharacterCardModel } from '@/components/character-card-types'
import type { BazaarAuctionListCharacter } from '@/lib/characterProfileTypes'
import type { BazaarListFilters } from '@/lib/bazaar-auctions-query'
import {
  type OutfitCatalogEntry,
  outfitRarityFilterLookKeyFromWikiRow,
} from '@tibia-true-face/shared'

export type BazaarAuctionRow = {
  auctionId: number
  /** Tibia Coins (Char Bazaar), not gold. */
  bidValue: number | null
  hasBeenBidded: boolean | null
  auctionEnd: string | null
  updatedAt: string
  character: BazaarAuctionListCharacter
}

export type BazaarListMeta = { total: number; truncated: boolean }

export function buildOutfitPickItems(
  outfits: readonly OutfitCatalogEntry[] | undefined,
  tierLabel: (tier: number) => string,
): { id: string; name: string }[] {
  if (!outfits?.length) return []
  const seen = new Set<string>()
  const rows: { id: string; name: string }[] = []
  for (const o of outfits) {
    const lookKey = outfitRarityFilterLookKeyFromWikiRow(o)
    if (!lookKey) continue
    for (let tier = 0; tier <= 3; tier++) {
      const pickId = `${lookKey}:${tier}`
      if (seen.has(pickId)) continue
      seen.add(pickId)
      rows.push({ id: pickId, name: `${o.name} (${tierLabel(tier)})` })
    }
  }
  return rows.sort((a, b) => a.name.localeCompare(b.name))
}

export function auctionToCardModel(row: BazaarAuctionRow): CharacterCardModel {
  const stableId = row.character.id ?? `auction-${row.auctionId}`
  return {
    id: stableId,
    name: row.character.name,
    world: row.character.world,
    level: row.character.level,
    vocation: row.character.vocation,
    sex: row.character.sex,
    achievementPoints: row.character.achievementPoints,
    bossPoints: row.character.bossPoints,
    huntingTaskPoints: row.character.huntingTaskPoints,
    charmPointsTotal: row.character.charmPointsTotal,
    gemLesser: row.character.gemLesser,
    gemRegular: row.character.gemRegular,
    gemGreater: row.character.gemGreater,
    animusMasteries: row.character.animusMasteries,
    transfer: row.character.transfer,
    battleyeDate: row.character.battleyeDate,
    transferType: row.character.transferType,
    outfit: row.character.outfit,
    pointStatSnapshot: row.character.pointStatSnapshot,
  }
}

export function bazaarFiltersFetchKey(f: BazaarListFilters, page: number): string {
  return `${JSON.stringify(f)}:${page}`
}
