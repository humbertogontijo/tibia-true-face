import { describe, expect, test } from 'bun:test'
import { getPublicWikiCatalog } from '../../../../scrapers/tibia-wiki/src/publicCatalog.ts'
import {
  ACHIEVEMENT_EXCLUSIVE_GROUPS,
  achievementAvailabilityForSlug,
  buildAchievementExclusiveGroupIndex,
} from './achievementExclusiveGroups'

describe('achievementExclusiveGroups', () => {
  test('every curated slug exists in the wiki catalog', () => {
    const catalog = getPublicWikiCatalog()
    const missing: string[] = []
    for (const group of ACHIEVEMENT_EXCLUSIVE_GROUPS) {
      for (const slug of group.slugs) {
        if (!catalog.achievementBySlug?.[slug]) missing.push(`${group.id}:${slug}`)
      }
    }
    expect(missing).toEqual([])
  })

  test('groups do not overlap across different group ids', () => {
    const index = buildAchievementExclusiveGroupIndex()
    const seen = new Map<string, string>()
    for (const [slug, groupId] of index.slugToGroupId) {
      const prev = seen.get(slug)
      expect(prev).toBeUndefined()
      seen.set(slug, groupId)
    }
  })

  test('pick-one group blocks peers', () => {
    const owned = new Set(['efreet_ally'])
    expect(achievementAvailabilityForSlug(owned, 'marid_ally')).toBe('blocked')
    expect(achievementAvailabilityForSlug(owned, 'efreet_ally')).toBe('unlocked')
  })

  test('available when no peer in the group is owned', () => {
    const owned = new Set<string>()
    expect(achievementAvailabilityForSlug(owned, 'marid_ally')).toBe('available')
    expect(achievementAvailabilityForSlug(owned, 'first_achievement')).toBe('available')
  })

  test("dreamer's challenge blocks only the paired achievement in each step", () => {
    const owned = new Set(['nightmare_knight'])
    expect(achievementAvailabilityForSlug(owned, 'bone_brother')).toBe('blocked')
    expect(achievementAvailabilityForSlug(owned, 'nightmare_walker')).toBe('available')
    expect(achievementAvailabilityForSlug(owned, 'lord_protector')).toBe('available')
    expect(achievementAvailabilityForSlug(owned, 'dread_lord')).toBe('available')
  })

  test('dreamers challenge outfit step is independent from enlistment step', () => {
    const owned = new Set(['bone_brother', 'skull_and_bones'])
    expect(achievementAvailabilityForSlug(owned, 'nightmare_walker')).toBe('blocked')
    expect(achievementAvailabilityForSlug(owned, 'nightmare_knight')).toBe('blocked')
    expect(achievementAvailabilityForSlug(owned, 'dread_lord')).toBe('available')
  })

  test('promotion vocations and dream courts seasons are not exclusive', () => {
    const owned = new Set(['berserker', 'champion_of_summer'])
    expect(achievementAvailabilityForSlug(owned, 'mastermind')).toBe('available')
    expect(achievementAvailabilityForSlug(owned, 'champion_of_winter')).toBe('available')
  })
})
