import type { AuctionEndUrgency } from '@/lib/auctionEndCountdown'

/**
 * Semantic tone for stats / urgency — used for character card point tiles and auction UI.
 */
export type AuctionStatTone = 'neutral' | 'green' | 'blue' | 'amber' | 'red' | 'muted'

/** Readable shells on `bg-card` — character card point tiles and compact stat rows. */
export const CHARACTER_CARD_STAT_SHELL: Record<AuctionStatTone, string> = {
  neutral: 'border border-border bg-muted/40 dark:bg-muted/30',
  green:
    'border border-emerald-600/35 bg-emerald-500/[0.1] dark:border-emerald-500/40 dark:bg-emerald-950/35',
  blue: 'border border-blue-600/35 bg-blue-500/[0.1] dark:border-blue-500/40 dark:bg-blue-950/35',
  amber:
    'border border-amber-600/35 bg-amber-500/[0.1] dark:border-amber-500/40 dark:bg-amber-950/35',
  red: 'border border-red-600/35 bg-red-500/[0.1] dark:border-red-500/40 dark:bg-red-950/35',
  muted: 'border border-border bg-muted/40 dark:bg-muted/30',
}

export function toneForAuctionUrgency(u: AuctionEndUrgency): AuctionStatTone {
  switch (u) {
    case 'comfortable':
      return 'green'
    case 'soon':
      return 'amber'
    case 'critical':
      return 'red'
    default:
      return 'muted'
  }
}
