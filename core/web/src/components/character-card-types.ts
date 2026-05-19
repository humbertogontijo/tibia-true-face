import type { CharacterOutfit, PublicPointStatSnapshot } from '@tibia-true-face/shared'
import type { ReactNode } from 'react'

/** Shared shape for account list and public profile header card */
export type CharacterCardModel = {
  id: string
  name: string
  world: string | null
  level: number | null
  vocation: string | null
  sex?: string | null
  achievementPoints: number | null
  bossPoints?: number | null
  huntingTaskPoints?: number | null
  charmPointsTotal?: number | null
  gemLesser?: number | null
  gemRegular?: number | null
  gemGreater?: number | null
  animusMasteries?: number | null
  /** World transfer open (Tibia Data `transfer_type === 'regular'`); not from Tibia.com listing scrape. */
  transfer?: boolean | null
  /** Worlds list `battleye_date`; `"release"` means green BattleEye icon. */
  battleyeDate?: string | null
  transferType?: string | null
  unlockedTitles?: number | null
  /** Tibia completed ratio in [0, 1]; null when inputs are missing. */
  completeness?: number | null
  outfit: CharacterOutfit | null
  /** Global point-stat snapshot (worker); tints stat tiles when present. */
  pointStatSnapshot?: PublicPointStatSnapshot
  /** Account-linked characters only; omitted on public profile */
  verifiedAt?: string | null
}

export type CharacterCardProps = {
  character: CharacterCardModel
  variant: 'account' | 'public' | 'bazaar'
  /** Meatball menu — anchored top-end on the compact card (when present). */
  menu?: ReactNode
  /** Bazaar: full-card action opens the profile modal (Link is not used). */
  onCardClick?: () => void
  className?: string
}

/** Bazaar list: static.tibia.com trade sprite only (no colorization). */
export type CharacterCardOutfitPreviewMode = 'colorized' | 'staticTrade'

export type CharacterCardCompactLayoutProps = {
  character: CharacterCardModel
  /** Pixel size for TibiaOutfitPreview width/height (responsive, from parent). */
  previewSize: number
  /** Uses compact layout transpose when true. */
  transpose?: boolean
  omitOuterPadding?: boolean
  /**
   * `staticTrade` uses static trade outfit URL (same box size as colorized preview).
   * Default `colorized` for account / profile cards.
   */
  outfitPreview?: CharacterCardOutfitPreviewMode
  /**
   * Bazaar / modal: rarity ring around trade outfit preview (filter-tier % for addons 1–3; exact `primary:0` for base).
   * When omitted, no ring.
   */
  outfitRarityPopulationPct?: number | null
  /** Bazaar list: wrap name/world/vocation/gems instead of truncating narrow columns. */
  wrapLongLabels?: boolean
}

/** Bazaar listing card: same layout and stats as CharacterCard, static-trade outfit. */
export type AuctionCardProps = Omit<CharacterCardProps, 'variant'>
