'use client'

import { useAuctionEndNow } from '@/hooks/use-auction-end-now'
import {
  describeAuctionEnd,
  formatShortTimeRemaining,
} from '@/lib/auctionEndCountdown'
import { formatLocaleDateTimeShort } from '@/lib/formatLocaleDate'
import {
  auctionStatShell,
  textClassForAuctionUrgency,
  toneForAuctionUrgency,
  type AuctionStatTone,
} from '@/lib/auctionStatTone'
import { cn } from '@/lib/utils'
import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'

function LabeledCell({
  label,
  children,
  tone = 'neutral',
  className,
}: {
  label: string
  children: ReactNode
  tone?: AuctionStatTone
  className?: string
}) {
  return (
    <div
      className={cn(
        'rounded-sm px-1.5 py-1 shadow-sm max-sm:px-1 max-sm:py-0.5 sm:px-1.5 sm:py-1',
        auctionStatShell[tone],
        className,
      )}
    >
      <p className="text-[0.55rem] font-semibold uppercase tracking-wide text-muted-foreground sm:text-[0.6rem]">
        {label}
      </p>
      <div className="mt-0 min-h-0 text-xs font-medium leading-snug sm:text-[0.8125rem] sm:leading-tight">
        {children}
      </div>
    </div>
  )
}

function formatGold(n: number | null) {
  if (n == null) return '—'
  return n.toLocaleString()
}

export type BazaarAuctionMetaGridProps = {
  transfer: boolean | null | undefined
  auctionEnd: string | null
  bidValue: number | null
  /** From Tibia list/detail: true = current/winning bid, false = minimum only. */
  hasBeenBidded?: boolean | null
  /** When true, countdown updates every second (current auctions tab). */
  live?: boolean
  className?: string
}

/**
 * Ends + bid cells. Past: short local end date. Active: compact time remaining only (no date line).
 * Cell + value color follow urgency: green (≥24h), amber (&lt;24h), red (&lt;1h), muted when ended.
 */
export function BazaarAuctionMetaGrid({
  auctionEnd,
  bidValue,
  hasBeenBidded,
  live = true,
  className,
}: BazaarAuctionMetaGridProps) {
  const t = useTranslations('bazaarMeta')
  const bidLabel =
    hasBeenBidded === false ? t('minimumBid') : t('bid')
  const tCount = useTranslations('countdown')
  const now = useAuctionEndNow(auctionEnd, live)
  const endInfo = describeAuctionEnd(auctionEnd, now, tCount)
  const endTone = toneForAuctionUrgency(endInfo.urgency)

  const endParsed = auctionEnd ? Date.parse(auctionEnd) : NaN
  const endIsPast =
    !Number.isNaN(endParsed) && endParsed <= now
  const endsPrimary =
    Number.isNaN(endParsed) || !auctionEnd
      ? endInfo.primary
      : endIsPast
        ? formatLocaleDateTimeShort(auctionEnd)
        : formatShortTimeRemaining(endParsed - now, tCount)

  return (
    <div className={cn('flex flex-wrap gap-1 sm:gap-1', className)}>
      <LabeledCell
        className="min-w-0 flex-[1_1_calc(50%-0.125rem)]"
        label={t('auctionEnd')}
        tone={endTone}
      >
        <span
          className={cn(
            'block font-semibold tabular-nums',
            textClassForAuctionUrgency(endInfo.urgency),
          )}
          title={endIsPast ? endInfo.absoluteLabel : undefined}
        >
          {endsPrimary}
        </span>
      </LabeledCell>
      <LabeledCell
        className="min-w-0 flex-[1_1_calc(50%-0.125rem)]"
        label={bidLabel}
        tone="blue"
      >
        <span className="font-semibold tabular-nums text-blue-900 dark:text-blue-300 sm:text-[0.9375rem]">
          {formatGold(bidValue)}
        </span>
      </LabeledCell>
    </div>
  )
}
