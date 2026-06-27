import { describe, expect, test } from 'bun:test'
import { getPublicWikiCatalog } from '../../../../scrapers/tibia-wiki/src/publicCatalog.ts'
import { correctedAchievementPoints } from './achievementPointsCorrections'
import { buildAchievementCompendiumLinkMaps } from './achievementCompendiumLinks'
import { bazaarMountRaritySlug } from './wikiCatalogTypes'
import { achievementSlugForStorage, normalizeAchievementTitleForSlug } from '../achievementSlug'

describe('achievementPointsCorrections', () => {
  test('fixes known wiki gaps and stale values', () => {
    expect(correctedAchievementPoints('hell_rider', null)).toBe(2)
    expect(correctedAchievementPoints('taskaholic', null)).toBe(6)
    expect(correctedAchievementPoints('workhorse', null)).toBe(3)
    expect(correctedAchievementPoints('pest_control', 7)).toBe(6)
  })

  test('outfit and mount linked achievements resolve with finite points', () => {
    const catalog = getPublicWikiCatalog()
    const maps = buildAchievementCompendiumLinkMaps(catalog)

    for (const id of maps.outfitFullKeyToAchievementId.values()) {
      const entry = catalog.achievementById?.[id]
      expect(entry?.points).toBeTypeOf('number')
      expect(Number.isFinite(entry!.points)).toBe(true)
    }
    for (const id of maps.mountIdToAchievementId.values()) {
      const entry = catalog.achievementById?.[id]
      expect(entry?.points).toBeTypeOf('number')
      expect(Number.isFinite(entry!.points)).toBe(true)
    }
  })

  test('catalog sum matches in-game cap after corrections (excluding unreleased wiki-only rows)', () => {
    const catalog = getPublicWikiCatalog()
    const unreleased = new Set(['notorious_worldsaver', 'smart_thinking', 'stagmeister'])
    let sum = 0
    for (const a of catalog.achievements) {
      if (unreleased.has(a.slug)) continue
      sum += a.points ?? 0
    }
    expect(sum).toBe(1467)
  })
})

describe('buildAchievementCompendiumLinkMaps', () => {
  test('links mage full outfit tier to Alumni', () => {
    const catalog = getPublicWikiCatalog()
    const maps = buildAchievementCompendiumLinkMaps(catalog)
    const mage = catalog.outfits.find((o) => o.name === 'Mage')
    expect(mage?.achievement).toBe('Alumni')
    const alumniId = '169'
    const fullKeys = maps.achievementIdToOutfitFullKeys.get(alumniId)
    expect(fullKeys?.length).toBeGreaterThan(0)
    for (const fullKey of fullKeys ?? []) {
      expect(maps.outfitFullKeyToAchievementId.get(fullKey)).toBe(alumniId)
    }
  })

  test('links mount client id to mount achievement', () => {
    const catalog = getPublicWikiCatalog()
    const maps = buildAchievementCompendiumLinkMaps(catalog)
    const donkey = catalog.mounts.find((m) => m.name === 'Donkey')
    expect(donkey?.achievement).toBeTruthy()
    const mountId = bazaarMountRaritySlug({
      mount_client_ids: String(donkey!.mount_id ?? '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    })
    const achSlug = achievementSlugForStorage(
      normalizeAchievementTitleForSlug(String(donkey!.achievement)),
    )
    const achId = catalog.achievementBySlug?.[achSlug]?.achievementId
    expect(maps.mountIdToAchievementId.get(mountId!)).toBe(achId ?? undefined)
  })
})
