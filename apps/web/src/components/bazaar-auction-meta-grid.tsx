'use client'

import { useAuctionEndNow } from '@/hooks/use-auction-end-now'
import {
  describeAuctionEnd,
  formatShortTimeRemaining,
} from '@/lib/auctionEndCountdown'
import { formatLocaleDateTimeShort } from '@/lib/formatLocaleDate'
import { Card, CardContent } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'

function LabeledCell({
  label,
  children,
  className,
}: {
  label: string
  children: ReactNode
  className?: string
}) {
  return (
    <Card className={cn('min-w-0 gap-0 py-0 sm:gap-0 sm:py-0', className)}>
      <CardContent className="px-1.5 py-1 max-sm:px-1 max-sm:py-0.5 sm:px-1.5 sm:py-1">
        <p className="text-[0.55rem] leading-none sm:text-[0.6rem]">{label}</p>
        <div className="mt-0 min-h-0 text-xs leading-snug sm:text-[0.8125rem] sm:leading-tight">
          {children}
        </div>
      </CardContent>
    </Card>
  )
}

function formatGold(n: number | null) {
  if (n == null) return '—'
  return n.toLocaleString()
}

export type BazaarAuctionMetaGridProps = {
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
      >
        <span className="block tabular-nums" title={endIsPast ? endInfo.absoluteLabel : undefined}>
          {endsPrimary}
        </span>
      </LabeledCell>
      <LabeledCell
        className="min-w-0 flex-[1_1_calc(50%-0.125rem)]"
        label={bidLabel}
      >
        <span className="tabular-nums sm:text-[0.9375rem]">{formatGold(bidValue)}</span>
      </LabeledCell>
    </div>
  )
}
