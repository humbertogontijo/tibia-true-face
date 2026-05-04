import type { PublicPointStatSnapshot, PointStatRarityTier } from '@tibia-true-face/shared'
import type { AuctionStatTone } from '@/lib/auctionStatTone'

const tierTones: Record<PointStatRarityTier, AuctionStatTone> = {
  mythic: 'red',
  rare: 'amber',
  uncommon: 'green',
  common: 'blue',
  floor: 'neutral',
}

/**
 * Map global point-stat tier (mythic…floor) to card shell colors.
 * Null share/tier → neutral base tile.
 */
export function pointStatTierToTileTone(
  tier: string | null | undefined,
): AuctionStatTone {
  if (tier == null || tier === '') return 'neutral'
  if (tier in tierTones) {
    return tierTones[tier as PointStatRarityTier]
  }
  return 'neutral'
}

const metricKeys = [
  'achievement',
  'hunting_task',
  'charm_total',
  'boss',
  'animus',
  'gems',
] as const

export function toneForPointStatFromSnapshot(
  snap: PublicPointStatSnapshot | null | undefined,
  metric: (typeof metricKeys)[number],
): AuctionStatTone | null {
  if (snap == null) return null
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const block = (snap as any)[metric] as
    | { value: number | null; share: number | null; tier: string | null }
    | undefined
  if (block == null) return null
  return pointStatTierToTileTone(block.tier)
}
