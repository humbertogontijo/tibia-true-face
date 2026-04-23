/**
 * Tibia Bazaar scrape fields stored as columns on `characters`.
 * These columns mirror the parsed auction page when a scrape is applied (see merge policy on `profileAuctionEnd`).
 */
export type BazaarOutfitEntry = {
  /** Look type id from Tibia character trade outfit GIF (`…/outfits/{id}_{addons}.gif`). */
  lookTypeId: string
  /** Addon tier 0–3 (same as Tibia trade sprite suffix). */
  type: number
}

export type BazaarStoreItemRow = {
  name: string
  amount: number
}

/** Parse `…/charactertrade/outfits/{lookTypeId}_{addons}.gif` from a full image URL. */
export function parseBazaarOutfitTradeGifUrl(src: string): {
  lookTypeId: string
  type: number
} | null {
  const m = /charactertrade\/outfits\/(\d+)_(\d+)\.gif/i.exec(src.trim())
  if (!m) return null
  const lookTypeId = m[1]!
  const type = Math.min(3, Math.max(0, Number(m[2])))
  const n = Number(lookTypeId)
  if (!Number.isFinite(n) || n <= 0) return null
  return { lookTypeId, type }
}

/** Parse `…/charactertrade/mounts/{mountId}.gif` from a full image URL. */
export function parseBazaarMountTradeGifUrl(src: string): string | null {
  const m = /charactertrade\/mounts\/(\d+)\.gif/i.exec(src.trim())
  if (!m) return null
  const mountId = m[1]!
  const n = Number(mountId)
  return Number.isFinite(n) && n > 0 ? mountId : null
}
