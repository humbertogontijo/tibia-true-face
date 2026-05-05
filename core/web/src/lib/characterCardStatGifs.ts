import { bazaarVocationSlugForDbValue } from '@tibia-true-face/shared'

/**
 * Pixel icons for character card point stats (`core/web/public/static/*.gif`).
 * Level uses `character.gif`; animus masteries use `animus_masteries.gif`.
 */
export const CHARACTER_CARD_STAT_GIFS = {
  achievement: '/static/achievement.gif',
  huntingTask: '/static/hunting_task.gif',
  boss: '/static/bosstiary.gif',
  charm: '/static/charm.gif',
  gems: '/static/gems.gif',
  level: '/static/character.gif',
  animus: '/static/animus_masteries.gif',
  battleye_green: '/static/battleye_green.gif',
  battleye_yellow: '/static/battleye_yellow.gif',
  outfits: '/static/outfit.gif',
  mounts: '/static/mount.gif',
  quests: '/static/quest.gif',
  items: '/static/items.gif',
  map: '/static/map.gif',
} as const

/** Tibia vocation row on the compact card (`knight.gif`, …). */
export function characterCardVocationGifSrc(
  vocation: string | null | undefined,
): string | undefined {
  if (vocation == null || vocation === '') return undefined
  const slug = bazaarVocationSlugForDbValue(vocation)
  if (slug == null) return undefined
  if (slug === 'none') return '/static/none_vocation.gif'
  return `/static/${slug}.gif`
}

/** Bazaar auction meta row icons (`core/web/public/static/*.gif`). */
export const BAZAAR_AUCTION_META_GIFS = {
  auctionEnd: '/static/character_trade.gif',
  bid: '/static/tibia_coin.gif',
} as const
