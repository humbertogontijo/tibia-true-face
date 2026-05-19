import { describe, expect, test } from 'bun:test'
import {
  CHARACTER_COMPLETENESS_DENOMINATOR,
  CHARACTER_COMPLETENESS_MAX,
  characterCompleteness,
  characterCompletenessHasInput,
  characterCompletenessNumerator,
  formatCharacterCompletenessPct,
} from './characterCompleteness'

describe('characterCompleteness', () => {
  test('denominator matches Tibia completed max (79_374)', () => {
    const expected =
      CHARACTER_COMPLETENESS_MAX.bossPoints +
      CHARACTER_COMPLETENESS_MAX.charmPointsTotal +
      CHARACTER_COMPLETENESS_MAX.achievementPoints * 10 +
      CHARACTER_COMPLETENESS_MAX.unlockedTitles * 100
    expect(CHARACTER_COMPLETENESS_DENOMINATOR).toBe(expected)
    expect(CHARACTER_COMPLETENESS_DENOMINATOR).toBe(79_374)
  })

  test('null when no inputs', () => {
    expect(characterCompletenessHasInput({})).toBe(false)
    expect(characterCompletenessNumerator({})).toBeNull()
    expect(characterCompleteness({})).toBeNull()
  })

  test('partial inputs treat missing stats as zero', () => {
    expect(characterCompleteness({ bossPoints: 1000 })).toBe(1000 / CHARACTER_COMPLETENESS_DENOMINATOR)
  })

  test('full max yields ratio 1', () => {
    expect(
      characterCompleteness({
        bossPoints: CHARACTER_COMPLETENESS_MAX.bossPoints,
        charmPointsTotal: CHARACTER_COMPLETENESS_MAX.charmPointsTotal,
        achievementPoints: CHARACTER_COMPLETENESS_MAX.achievementPoints,
        unlockedTitles: CHARACTER_COMPLETENESS_MAX.unlockedTitles,
      }),
    ).toBe(1)
  })

  test('formatCharacterCompletenessPct', () => {
    expect(formatCharacterCompletenessPct(0.734)).toBe('73.4%')
    expect(formatCharacterCompletenessPct(null)).toBeNull()
  })
})
