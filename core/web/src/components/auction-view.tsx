'use client'

import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import { BazaarAuctionMetaGrid } from '@/components/bazaar-auction-meta-grid'
import { CharacterView, type CharacterViewProps } from '@/components/character-view'
import { ProfileStatCell } from '@/components/profile-stat-cells'
import { describeAuctionEnd } from '@/lib/auctionEndCountdown'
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
  return (
    <ProfileStatCell label={t('auctionEnds')}>
      <span className="block tabular-nums">{info.primary}</span>
      <span className="mt-1 block text-xs">{info.absoluteLabel}</span>
    </ProfileStatCell>
  )
}

/** Bazaar auction modal: character sections plus listing ends/bid (or scraped profile auction end). */
export function AuctionView({ listingAuction = null, ...props }: AuctionViewProps) {
  const overviewAddon: ReactNode =
    listingAuction != null ? (
      <BazaarAuctionMetaGrid
        auctionEnd={listingAuction.auctionEnd}
        bidValue={listingAuction.bidValue}
        hasBeenBidded={listingAuction.hasBeenBidded}
        live={listingAuction.live}
        className="pt-2"
      />
    ) : props.character.profileAuctionEnd ? (
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <AuctionEndFromProfileIso iso={props.character.profileAuctionEnd} />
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
