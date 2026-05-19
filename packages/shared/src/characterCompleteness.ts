/**
 * "Tibia completed" score — same weighting as community tools (e.g. GuildStats):
 * (boss + charm + achievement×10 + titles×100) / max possible.
 *
 * Maxima follow Tibia highscores caps (updated periodically in-game).
 */
export const CHARACTER_COMPLETENESS_MAX = {
  bossPoints: 27_000,
  charmPointsTotal: 27_134,
  achievementPoints: 1_464,
  unlockedTitles: 106,
} as const

export const CHARACTER_COMPLETENESS_DENOMINATOR =
  CHARACTER_COMPLETENESS_MAX.bossPoints +
  CHARACTER_COMPLETENESS_MAX.charmPointsTotal +
  CHARACTER_COMPLETENESS_MAX.achievementPoints * 10 +
  CHARACTER_COMPLETENESS_MAX.unlockedTitles * 100

export type CharacterCompletenessInput = {
  bossPoints?: number | null
  charmPointsTotal?: number | null
  achievementPoints?: number | null
  unlockedTitles?: number | null
}

function nonNegativeInt(v: number | null | undefined): number {
  if (v == null || !Number.isFinite(v)) return 0
  return Math.max(0, Math.trunc(v))
}

export function characterCompletenessHasInput(input: CharacterCompletenessInput): boolean {
  return (
    input.bossPoints != null ||
    input.charmPointsTotal != null ||
    input.achievementPoints != null ||
    input.unlockedTitles != null
  )
}

/** Raw weighted numerator before dividing by {@link CHARACTER_COMPLETENESS_DENOMINATOR}. */
export function characterCompletenessNumerator(input: CharacterCompletenessInput): number | null {
  if (!characterCompletenessHasInput(input)) return null
  return (
    nonNegativeInt(input.bossPoints) +
    nonNegativeInt(input.charmPointsTotal) +
    nonNegativeInt(input.achievementPoints) * 10 +
    nonNegativeInt(input.unlockedTitles) * 100
  )
}

/** Ratio in [0, 1] (can exceed 1 if game caps move before constants are updated). */
export function characterCompleteness(input: CharacterCompletenessInput): number | null {
  const numerator = characterCompletenessNumerator(input)
  if (numerator == null) return null
  return numerator / CHARACTER_COMPLETENESS_DENOMINATOR
}

/** Percent string for UI, e.g. `73.4%`; null when no inputs. */
export function formatCharacterCompletenessPct(ratio: number | null | undefined): string | null {
  if (ratio == null || !Number.isFinite(ratio)) return null
  return `${(ratio * 100).toFixed(1)}%`
}
