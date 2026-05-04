/**
 * Merge bazaar listing fields with Tibia Data API snapshot using `auction_end` vs
 * `information.timestamp` (newer source wins per field with fallback to the other).
 */

export type AuctionProfileSlice = {
  auctionEnd: Date | null
  world: string | null
  level: number | null
  vocation: string | null
  sex: string | null
  achievementPoints: number | null
}

export type TibiaProfileSlice = {
  informationTimestamp: Date
  world: string | null
  level: number | null
  vocation: string | null
  sex: string | null
  achievementPoints: number | null
}

export type MergedProfile = {
  world: string | null
  level: number | null
  vocation: string | null
  sex: string | null
  achievementPoints: number | null
}

function coalescePrefer<T>(
  auctionWins: boolean,
  a: T | null | undefined,
  b: T | null | undefined,
): T | null {
  if (auctionWins) {
    return a ?? b ?? null
  }
  return b ?? a ?? null
}

/** Returns whether the auction listing side should be preferred when both sources exist. */
export function auctionListingWinsMerge(
  auctionEnd: Date | null,
  informationTimestamp: Date | null,
): boolean {
  if (auctionEnd == null && informationTimestamp == null) return true
  if (auctionEnd == null) return false
  if (informationTimestamp == null) return true
  return auctionEnd.getTime() >= informationTimestamp.getTime()
}

export function mergeAuctionAndTibiaProfile(
  listing: AuctionProfileSlice | null,
  tibia: TibiaProfileSlice | null,
): MergedProfile {
  if (!listing && !tibia) {
    return {
      world: null,
      level: null,
      vocation: null,
      sex: null,
      achievementPoints: null,
    }
  }
  if (!listing) {
    return {
      world: tibia!.world,
      level: tibia!.level,
      vocation: tibia!.vocation,
      sex: tibia!.sex,
      achievementPoints: tibia!.achievementPoints,
    }
  }
  if (!tibia) {
    return {
      world: listing.world,
      level: listing.level,
      vocation: listing.vocation,
      sex: listing.sex,
      achievementPoints: listing.achievementPoints,
    }
  }

  const auctionWins = auctionListingWinsMerge(listing.auctionEnd, tibia.informationTimestamp)

  return {
    world: coalescePrefer(auctionWins, listing.world, tibia.world),
    level: coalescePrefer(auctionWins, listing.level, tibia.level),
    vocation: coalescePrefer(auctionWins, listing.vocation, tibia.vocation),
    sex: coalescePrefer(auctionWins, listing.sex, tibia.sex),
    achievementPoints: coalescePrefer(
      auctionWins,
      listing.achievementPoints,
      tibia.achievementPoints,
    ),
  }
}
