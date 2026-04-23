import type { ParsedBazaarAuction } from './types'

/**
 * Scalar/json columns for the `auctions` table (listing snapshot, no relation tables).
 */
export function parsedAuctionToAuctionScalarColumns(parsed: ParsedBazaarAuction): {
  world: string
  level: number
  vocation: string
  sex: string
  skills: ParsedBazaarAuction['skills']
  achievementPoints: number
  bossPoints: number
  huntingTaskPoints: number
  outfit: ParsedBazaarAuction['outfit']
  transfer: boolean
  charmExpansion: boolean
  charmPointsTotal: number
  hirelingCount: number
  hirelingJobs: number
  hirelingOutfits: number
  huntingSlot: boolean
  preySlot: boolean
  animusMasteries: number
  imbuements: string[]
  quests: string[]
  items: string[]
  gemLesser: number
  gemRegular: number
  gemGreater: number
  greaterGems: string[]
} {
  const sex = parsed.sex === 'female' ? 'female' : 'male'
  return {
    world: parsed.world,
    level: parsed.level,
    vocation: parsed.vocationName,
    sex,
    skills: parsed.skills,
    achievementPoints: parsed.achievementPoints,
    bossPoints: parsed.bossPoints,
    huntingTaskPoints: parsed.huntingTaskPoints,
    outfit: parsed.outfit,
    transfer: parsed.transfer,
    charmExpansion: parsed.charmExpansion,
    charmPointsTotal: parsed.charmPointsTotal,
    hirelingCount: parsed.hirelings.count,
    hirelingJobs: parsed.hirelings.jobs,
    hirelingOutfits: parsed.hirelings.outfits,
    huntingSlot: parsed.huntingSlot,
    preySlot: parsed.preySlot,
    animusMasteries: parsed.animusMasteries,
    imbuements: parsed.imbuements,
    quests: parsed.quests,
    items: parsed.items,
    gemLesser: parsed.gems.lesser,
    gemRegular: parsed.gems.regular,
    gemGreater: parsed.gems.greater,
    greaterGems: parsed.greaterGems,
  }
}
