'use client'

import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import { BazaarAuctionMetaGrid } from '@/components/bazaar-auction-meta-grid'
import { CharacterView, type CharacterViewProps } from '@/components/character-view'
import { ProfileStatCell } from '@/components/profile-stat-cells'
import { cn } from '@/lib/utils'
import { describeAuctionEnd } from '@/lib/auctionEndCountdown'
import {
  auctionStatShell,
  textClassForAuctionUrgency,
  toneForAuctionUrgency,
} from '@/lib/auctionStatTone'
import { useAuctionEndNow } from '@/hooks/use-auction-end-now'

/** Bazaar row context when opening the auction profile from the list (ends + bid). */
export type AuctionListingSnapshot = {
  auctionEnd: string | null
  bidValue: number | null
  hasBeenBidded: boolean | null
  live: boolean
}

export type AuctionViewProps = Omit<
  CharacterViewProps,
  'overviewAddon' | 'overviewMenu' | 'outfitPreview'
> & {
  listingAuction?: AuctionListingSnapshot | null
}

function AuctionEndFromProfileIso({ iso }: { iso: string }) {
  const t = useTranslations('profile')
  const tCount = useTranslations('countdown')
  const endMs = Date.parse(iso)
  const live = !Number.isNaN(endMs) && endMs > Date.now()
  const now = useAuctionEndNow(iso, live)
  const info = describeAuctionEnd(iso, now, tCount)
  const tone = toneForAuctionUrgency(info.urgency)
  return (
    <ProfileStatCell label={t('auctionEnds')} className={auctionStatShell[tone]}>
      <span className={cn('block font-semibold tabular-nums', textClassForAuctionUrgency(info.urgency))}>
        {info.primary}
      </span>
      <span className="mt-1 block text-xs text-muted-foreground">{info.absoluteLabel}</span>
    </ProfileStatCell>
  )
}

/** Bazaar auction modal: character sections plus listing ends/bid (or scraped profile auction end). */
export function AuctionView({ listingAuction = null, ...props }: AuctionViewProps) {
  const { character } = props

  const overviewAddon: ReactNode =
    listingAuction != null ? (
      <BazaarAuctionMetaGrid
        transfer={character.transfer}
        auctionEnd={listingAuction.auctionEnd}
        bidValue={listingAuction.bidValue}
        hasBeenBidded={listingAuction.hasBeenBidded}
        live={listingAuction.live}
        className="border-t border-border/50 pt-2"
      />
    ) : character.profileAuctionEnd ? (
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <AuctionEndFromProfileIso iso={character.profileAuctionEnd} />
      </div>
    ) : null

  return (
    <CharacterView
      {...props}
      outfitPreview="staticTrade"
      overviewAddon={overviewAddon}
    />
  )
}
