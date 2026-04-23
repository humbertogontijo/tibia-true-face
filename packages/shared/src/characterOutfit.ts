/**
 * Unified outfit snapshot for a character: Tibia look type id, addon tier (0–3),
 * and four palette indices (same order as Tibia client / API).
 */
export type CharacterOutfit = {
  id: string
  addons: 0 | 1 | 2 | 3
  colors: number[]
  /** Tibia client mount id (stringified), e.g. `"373"`. Omitted when not mounted. */
  mountId?: string | null
}

/** Parse Tibia bazaar auction outfit image filename stem (e.g. `130_3` from `…/outfits/130_3.gif`). */
export function outfitFromBazaarGifStem(stem: string): CharacterOutfit {
  const s = stem.trim()
  const m = /^(\d+)_([0-3])$/u.exec(s)
  if (m) {
    return {
      id: m[1]!,
      addons: Number(m[2]) as CharacterOutfit['addons'],
      colors: [],
    }
  }
  return { id: s || '0', addons: 3, colors: [] }
}
