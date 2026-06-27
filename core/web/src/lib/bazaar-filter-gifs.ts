import {
  BAZAAR_AUCTION_META_GIFS,
  CHARACTER_CARD_STAT_GIFS,
  characterCardVocationGifSrc,
} from '@/lib/characterCardStatGifs'
import { isBazaarVocationSlug } from '@tibia-true-face/shared'
import type { BazaarBattleyeFilter } from '@/lib/bazaar-auctions-query'

/** Accordion section hero icons (`/public/static`). `null` = render placeholder glyph. */
export const BAZAAR_FILTER_SECTION_GIFS = {
  stats: CHARACTER_CARD_STAT_GIFS.level,
  accomplishments: CHARACTER_CARD_STAT_GIFS.map,
  outfits: CHARACTER_CARD_STAT_GIFS.outfits,
  mounts: CHARACTER_CARD_STAT_GIFS.mounts,
  quests: CHARACTER_CARD_STAT_GIFS.quests,
  characterItems: CHARACTER_CARD_STAT_GIFS.items,
} as const

export const BAZAAR_FILTER_BID_SECTION_GIF = BAZAAR_AUCTION_META_GIFS.bid

export function bazaarFilterBattleyeGifSrc(
  value: BazaarBattleyeFilter,
): string | undefined {
  if (value === 'release') return CHARACTER_CARD_STAT_GIFS.battleye_green
  if (value === 'dated') return CHARACTER_CARD_STAT_GIFS.battleye_yellow
  return undefined
}

export function bazaarFilterVocationGifSrc(vocationToken: string): string {
  const s = vocationToken.trim()
  if (isBazaarVocationSlug(s)) {
    if (s === 'none') return '/static/none_vocation.gif'
    return `/static/${s}.gif`
  }
  return characterCardVocationGifSrc(s) ?? '/static/none_vocation.gif'
}

export function bazaarFilterTransferRowGifSrc(): string {
  return BAZAAR_AUCTION_META_GIFS.auctionEnd
}

export const BAZAAR_COMPENDIUM_COLUMN_GIFS = {
  achievement: CHARACTER_CARD_STAT_GIFS.achievement,
  bestiary: '/static/bestiary.gif',
  bosstiary: CHARACTER_CARD_STAT_GIFS.boss,
} as const
