import { describe, expect, test } from 'bun:test'
import {
  mergeBazaarAchievementSlugs,
  mergeBestiaryProgress,
  mergeBosstiaryProgress,
  normalizeBestiaryEntrySlug,
} from './compendiumMerge'
import type { BestiaryEntry, BestiaryProgress, BosstiaryProgress } from './bestiaryBosstiary'

describe('mergeBazaarAchievementSlugs', () => {
  test('unions and dedupes', () => {
    expect(mergeBazaarAchievementSlugs(['a', 'b'], ['b', 'c'])).toEqual(['a', 'b', 'c'])
  })
  test('null stored uses incoming only', () => {
    expect(mergeBazaarAchievementSlugs(null, ['x'])).toEqual(['x'])
  })
})

describe('mergeBestiaryProgress', () => {
  test('higher step wins', () => {
    const stored: BestiaryProgress = {
      entries: [
        {
          slug: 'dragon',
          name: 'Dragon',
          step: 2,
          kills: 100,
          masteryUnlocked: false,
        },
      ],
    }
    const incoming: BestiaryProgress = {
      entries: [
        {
          slug: 'dragon',
          name: 'Dragon',
          step: 3,
          kills: 50,
          masteryUnlocked: false,
        },
      ],
    }
    const m = mergeBestiaryProgress(stored, incoming)
    expect(m.entries).toHaveLength(1)
    expect(m.entries[0]!.step).toBe(3)
  })

  test('mastery from either side', () => {
    const a: BestiaryEntry = {
      slug: 'rat',
      name: 'Rat',
      step: 4,
      kills: 500,
      masteryUnlocked: false,
    }
    const b: BestiaryEntry = {
      slug: 'rat',
      name: 'Rat',
      step: 4,
      kills: 500,
      masteryUnlocked: true,
    }
    const m = mergeBestiaryProgress({ entries: [a] }, { entries: [b] })
    expect(m.entries[0]!.masteryUnlocked).toBe(true)
  })

  test('slug from name when missing', () => {
    const e: BestiaryEntry = {
      name: 'Dragon Lord',
      step: 1,
      kills: 0,
      masteryUnlocked: false,
    }
    expect(normalizeBestiaryEntrySlug(e)).toBeTruthy()
  })
})

describe('mergeBosstiaryProgress', () => {
  test('keeps union of creatures', () => {
    const stored: BosstiaryProgress = {
      entries: [{ slug: 'bossa', name: 'A', step: 2, kills: 10 }],
    }
    const incoming: BosstiaryProgress = {
      entries: [{ slug: 'bossb', name: 'B', step: 1, kills: 5 }],
    }
    const m = mergeBosstiaryProgress(stored, incoming)
    expect(m.entries.map((x) => x.slug).sort()).toEqual(['bossa', 'bossb'])
  })
})
