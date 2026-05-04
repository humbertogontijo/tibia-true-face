import type {
  BestiaryProgress,
  BosstiaryProgress,
  CharacterOutfit,
  ParsedAchievementCatalog,
} from '@tibia-true-face/shared'

export type {
  BestiaryProgress,
  BosstiaryProgress,
  CharacterOutfit,
  ParsedAchievementCatalog,
}

export type CharacterSkillsObject = {
  magic: number
  club: number
  fist: number
  sword: number
  fishing: number
  axe: number
  distance: number
  shielding: number
}

export type Outfit = { lookTypeId: string; type: number }

/** Summary row from the Tibia auction list pages. */
export type AuctionListBlock = {
  id: number
  hasBeenBidded: boolean
  bidValue: number
}

export type ParsedBazaarAuction = {
  auctionId: number
  nickname: string
  auctionEnd: number
  bidValue: number
  hasBeenBidded: boolean
  outfit: CharacterOutfit
  world: string
  vocationName: string
  sex: 'male' | 'female'
  level: number
  achievementPoints: number
  bossPoints: number
  huntingTaskPoints: number
  skills: CharacterSkillsObject
  transfer: boolean
  achievements: string[]
  charmExpansion: boolean
  charmPointsTotal: number
  hirelings: { count: number; jobs: number; outfits: number }
  huntingSlot: boolean
  preySlot: boolean
  animusMasteries: number
  imbuements: string[]
  quests: string[]
  items: string[]
  gems: { lesser: number; regular: number; greater: number }
  greaterGems: string[]
  storeItems: { name: string; amount: number }[]
  outfits: Outfit[]
  storeOutfits: Outfit[]
  mounts: string[]
  storeMounts: string[]
  bestiary: BestiaryProgress
  bosstiary: BosstiaryProgress
}
