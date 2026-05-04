'use client'

import { useAuctionEndNow } from '@/hooks/use-auction-end-now'
import {
  describeAuctionEnd,
  formatShortTimeRemaining,
} from '@/lib/auctionEndCountdown'
import { formatLocaleDateTimeShort } from '@/lib/formatLocaleDate'
import { Card, CardContent } from '@/components/ui/card'
import {
  AUCTION_META_CARD_SHELL,
  formatBazaarBidTibiaCoins,
  type AuctionStatTone,
  toneForAuctionUrgency,
  toneForBazaarBidTibiaCoins,
} from '@/lib/auctionStatTone'
import { BAZAAR_AUCTION_META_GIFS } from '@/lib/characterCardStatGifs'
import { cn } from '@/lib/utils'
import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'

function LabeledCell({
  label,
  tone,
  iconSrc,
  children,
  className,
}: {
  label: string
  tone: AuctionStatTone
  iconSrc: string
  children: ReactNode
  className?: string
}) {
  return (
    <Card
      className={cn(
        'min-w-0 w-full gap-0 py-0 shadow-none sm:gap-0 sm:py-0',
        AUCTION_META_CARD_SHELL[tone],
        className,
      )}
    >
      <CardContent className="flex min-w-0 flex-row items-start gap-1.5 px-2 py-1.5 max-sm:gap-1 max-sm:px-1.5 max-sm:py-1 sm:gap-2 sm:px-2.5 sm:py-2">
        {/* eslint-disable-next-line @next/next/no-img-element -- Tibia pixel asset */}
        <img
          src={iconSrc}
          alt=""
          className="mt-px size-[1.125rem] shrink-0 object-contain [image-rendering:pixelated] sm:mt-0 sm:size-5"
        />
        <div className="min-w-0 flex-1">
          <p className="text-[0.55rem] font-medium leading-none text-muted-foreground sm:text-[0.6rem]">
            {label}
          </p>
          <div className="mt-0.5 min-h-0 text-xs font-semibold leading-snug text-foreground sm:text-[0.8125rem] sm:leading-tight">
            {children}
          </div>
        </div>
      </CardContent>
    </Card>
  )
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

  const endTone = endIsPast
    ? 'muted'
    : toneForAuctionUrgency(endInfo.urgency)
  const bidTone = toneForBazaarBidTibiaCoins(bidValue)

  return (
    <div
      className={cn(
        'grid w-full min-w-0 grid-cols-2 gap-1.5 sm:gap-2',
        className,
      )}
    >
      <LabeledCell
        tone={endTone}
        iconSrc={BAZAAR_AUCTION_META_GIFS.auctionEnd}
        label={t('auctionEnd')}
      >
        <span
          className="block tabular-nums sm:text-[0.9375rem]"
          title={endIsPast ? endInfo.absoluteLabel : undefined}
        >
          {endsPrimary}
        </span>
      </LabeledCell>
      <LabeledCell
        tone={bidTone}
        iconSrc={BAZAAR_AUCTION_META_GIFS.bid}
        label={bidLabel}
      >
        <span className="tabular-nums sm:text-[0.9375rem]">
          {formatBazaarBidTibiaCoins(bidValue)}
        </span>
      </LabeledCell>
    </div>
  )
}
