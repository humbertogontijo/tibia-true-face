import type { AuctionEndUrgency } from '@/lib/auctionEndCountdown'

/** Shared card shells for auction-related stat cells (bazaar grid + profile overview). */
export type AuctionStatTone = 'neutral' | 'green' | 'blue' | 'amber' | 'red' | 'muted'

/** Matches bazaar/meta/insight tiles — single border weight, readable on `bg-card`. */
export const auctionStatShell: Record<AuctionStatTone, string> = {
  neutral: 'border border-border/70 bg-muted/25 dark:bg-muted/20',
  green:
    'border border-emerald-500/40 bg-emerald-500/[0.09] dark:border-emerald-500/35 dark:bg-emerald-950/25',
  blue: 'border border-blue-500/38 bg-blue-500/[0.08] dark:border-blue-500/32 dark:bg-blue-950/25',
  amber:
    'border border-amber-500/42 bg-amber-500/[0.1] dark:border-amber-500/38 dark:bg-amber-950/20',
  red: 'border border-red-500/42 bg-red-500/[0.08] dark:border-red-500/38 dark:bg-red-950/22',
  muted: 'border border-border/65 bg-muted/35 dark:bg-muted/25',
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

export function textClassForAuctionUrgency(u: AuctionEndUrgency): string {
  switch (u) {
    case 'comfortable':
      return 'text-emerald-800 dark:text-emerald-400'
    case 'soon':
      return 'text-amber-800 dark:text-amber-400'
    case 'critical':
      return 'text-red-800 dark:text-red-400'
    default:
      return 'text-muted-foreground'
  }
}
