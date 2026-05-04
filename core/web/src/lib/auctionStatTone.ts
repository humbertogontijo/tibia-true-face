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

/**
 * Same tints as {@link CHARACTER_CARD_STAT_SHELL} with `border-2` for bazaar footer tiles
 * (matches parent `Card` stroke weight).
 */
export const AUCTION_META_CARD_SHELL: Record<AuctionStatTone, string> =
  Object.fromEntries(
    (Object.entries(CHARACTER_CARD_STAT_SHELL) as [AuctionStatTone, string][]).map(
      ([tone, shell]) => [tone, shell.replace('border border-', 'border-2 border-')] as const,
    ),
  ) as Record<AuctionStatTone, string>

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

/**
 * Tibia Char Bazaar `bid_value` is **Tibia Coins** (integer), not gold.
 * Coerces to a whole TC amount for tone bucketing; invalid input → null.
 */
export function preprocessBazaarBidTibiaCoins(
  raw: number | null | undefined,
): number | null {
  if (raw == null || !Number.isFinite(raw)) return null
  const n = Math.trunc(raw)
  if (n <= 0) return null
  return n
}

/**
 * Locale-formatted Tibia Coin bid for compact meta rows (integer TC).
 */
export function formatBazaarBidTibiaCoins(raw: number | null | undefined): string {
  const tc = preprocessBazaarBidTibiaCoins(raw)
  if (tc == null) return '—'
  return tc.toLocaleString()
}

/**
 * Bid accent from **Tibia Coins** using log₁₀ bands (stable as the market shifts; same idea as
 * exevo history-server: compare within similarly sized deals — here without a live cohort).
 * Approximate TC anchors: &lt;250 muted · &lt;1k neutral · &lt;3k blue · &lt;10k green · &lt;40k amber · rest red.
 */
export function toneForBazaarBidTibiaCoins(raw: number | null): AuctionStatTone {
  const tc = preprocessBazaarBidTibiaCoins(raw)
  if (tc == null) return 'muted'
  const log = Math.log10(tc)
  if (log < 2.4) return 'muted'
  if (log < 3.0) return 'neutral'
  if (log < 3.48) return 'blue'
  if (log < 4.0) return 'green'
  if (log < 4.6) return 'amber'
  return 'red'
}
