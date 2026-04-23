/**
 * Fallback slug when a creature name is not in the TibiaWiki-derived catalog
 * (same compact rule as `scripts/generate-catalogs.mjs`).
 */
export function creatureDisplayNameToSlug(displayName: string): string {
  return displayName.trim().toLowerCase().replace(/[^a-z0-9]/g, '')
}
