/** Matches `pr-2` + `pb-2` on outfit VisualSlot so the canvas fits the padded box. */
const VISUAL_SLOT_OUTFIT_INSET_PX = 8

/**
 * Outfit preview box (px) — bazaar grid, profile overview, and character cards
 * (matches VisualSlot padding on the character page).
 */
export const CHARACTER_CARD_OUTFIT_PREVIEW_PX = 128

export function visualSlotOutfitCanvasPx(previewSize: number) {
  return Math.max(24, previewSize - VISUAL_SLOT_OUTFIT_INSET_PX)
}
