/**
 * Global rarity styling (population % of characters holding a catalog entry).
 * Lower % = rarer. Tweak bounds here only.
 */
export const BAZAAR_RARITY_THRESHOLDS = {
  mythicMaxPopulationPct: 0.05,
  rareMaxPopulationPct: 0.35,
  uncommonMaxPopulationPct: 4,
} as const

/** Wiki `levelrequired` at or above this uses a slightly rarer tint in the item picker (display only). */
export const BAZAAR_ITEM_HIGH_LEVEL_FOR_EXTRA_RARITY = 400

/**
 * Multiplier applied to population % for high-level items so label tint shifts toward rarer colors.
 * Does not change `rarity_catalog` or API data.
 */
export const BAZAAR_HIGH_LEVEL_ITEM_POPULATION_TINT_SCALE = 0.65

/**
 * Effective population % for bazaar item label tint. High `levelrequired` scales % down so the
 * rarity tier (mythic / rare / uncommon / common) shifts toward rarer colors without touching stored metrics.
 */
export function effectiveBazaarItemPopulationPctForTint(
  populationPct: number,
  levelRequired: number | null | undefined,
): number {
  if (
    levelRequired == null ||
    !Number.isFinite(levelRequired) ||
    levelRequired < BAZAAR_ITEM_HIGH_LEVEL_FOR_EXTRA_RARITY
  ) {
    return populationPct
  }
  return populationPct * BAZAAR_HIGH_LEVEL_ITEM_POPULATION_TINT_SCALE
}

function tierOf(populationPct: number | null | undefined): 0 | 1 | 2 | 3 | 4 {
  if (populationPct == null || !Number.isFinite(populationPct)) return 0
  const { mythicMaxPopulationPct, rareMaxPopulationPct, uncommonMaxPopulationPct } =
    BAZAAR_RARITY_THRESHOLDS
  if (populationPct <= mythicMaxPopulationPct) return 4
  if (populationPct <= rareMaxPopulationPct) return 3
  if (populationPct <= uncommonMaxPopulationPct) return 2
  return 1
}

/** Pixel-sprite slots (featured item, outfit/mount icons). */
export function bazaarRaritySlotClass(populationPct: number | null | undefined): string {
  switch (tierOf(populationPct)) {
    case 4:
      return 'ring-2 ring-amber-500/90 ring-offset-2 ring-offset-background shadow-[0_0_12px_rgba(245,158,11,0.35)]'
    case 3:
      return 'ring-2 ring-violet-500/75 ring-offset-1 ring-offset-background'
    case 2:
      return 'ring-2 ring-sky-500/55 ring-offset-1 ring-offset-background'
    default:
      return ''
  }
}

/** Table rows (achievements / bestiary / bosstiary). */
export function bazaarRarityTableRowClass(populationPct: number | null | undefined): string {
  switch (tierOf(populationPct)) {
    case 4:
      return 'border-l-4 border-amber-500/85 bg-amber-500/[0.06]'
    case 3:
      return 'border-l-4 border-violet-500/70 bg-violet-500/[0.05]'
    case 2:
      return 'border-l-4 border-sky-500/55 bg-sky-500/[0.04]'
    default:
      return ''
  }
}

/** Inline labels (quest lines, compact achievement names). */
export function bazaarRarityTextClass(populationPct: number | null | undefined): string {
  switch (tierOf(populationPct)) {
    case 4:
      return 'text-amber-600 dark:text-amber-400 font-medium'
    case 3:
      return 'text-violet-600 dark:text-violet-400'
    case 2:
      return 'text-sky-700 dark:text-sky-400'
    default:
      return ''
  }
}
