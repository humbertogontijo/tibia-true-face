import { creatureDisplayNameToSlug } from './creatureSlug'

/**
 * Slug for a bestiary row from auction HTML (display name).
 * Same rule as TibiaWiki `splitExpandedCreatures` / generated `bestiary.json` (strip non-alphanumeric).
 */
export function bestiarySlugForAuctionName(name: string): string {
  return creatureDisplayNameToSlug(name)
}

export function bosstiarySlugForAuctionName(name: string): string {
  return creatureDisplayNameToSlug(name)
}
