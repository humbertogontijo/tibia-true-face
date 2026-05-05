'use client'

import { useAuctionEndNow } from '@/hooks/use-auction-end-now'
import {
  describeAuctionEnd,
  formatShortTimeRemaining,
} from '@/lib/auctionEndCountdown'
import { formatLocaleDateTimeShort } from '@/lib/formatLocaleDate'
import {
  formatBazaarBidTibiaCoins,
  toneForAuctionUrgency,
  toneForBazaarBidTibiaCoins,
} from '@/lib/auctionStatTone'
import { BAZAAR_AUCTION_META_GIFS } from '@/lib/characterCardStatGifs'
import { StatPixCard } from '@/components/stat-pix-card'
import { cn } from '@/lib/utils'
import { useTranslations } from 'next-intl'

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

  const bidText = formatBazaarBidTibiaCoins(bidValue)
  const bidAria =
    hasBeenBidded === false
      ? `${t('minimumBid')}: ${bidText}`
      : `${t('bid')}: ${bidText}`

  return (
    <div
      className={cn(
        '@container/point-stats grid w-full min-w-0 grid-cols-2 gap-1.5 sm:gap-2',
        className,
      )}
    >
      <StatPixCard
        shell="auction"
        tone={endTone}
        title={endIsPast ? endInfo.absoluteLabel : undefined}
        ariaLabel={`${t('auctionEnd')}: ${endsPrimary}`}
        leading={{ type: 'image', src: BAZAAR_AUCTION_META_GIFS.auctionEnd }}
        value={endsPrimary}
        valueSlotClassName="sm:text-[0.9375rem]"
      />
      <StatPixCard
        shell="auction"
        tone={bidTone}
        ariaLabel={bidAria}
        leading={{ type: 'image', src: BAZAAR_AUCTION_META_GIFS.bid }}
        value={bidText}
        valueSlotClassName="sm:text-[0.9375rem]"
      />
    </div>
  )
}
