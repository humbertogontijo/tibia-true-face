import { describe, expect, test } from 'bun:test'
import { getPublicWikiCatalog } from '../../../../scrapers/tibia-wiki/src/publicCatalog.ts'
import {
  buildAchievementCompendiumLinkMaps,
  syncCompendiumOnAchievementIdsChange,
  syncCompendiumOnMountIdsChange,
  syncCompendiumOnOutfitKeysChange,
} from './achievementCompendiumLinks'

const catalog = getPublicWikiCatalog()
const maps = buildAchievementCompendiumLinkMaps(catalog)
const alumniId = '169'
const mageFullKey = [...maps.achievementIdToOutfitFullKeys.get(alumniId) ?? []][0]!

describe('syncCompendiumOnOutfitKeysChange', () => {
  test('adding full outfit adds linked achievement', () => {
    const out = syncCompendiumOnOutfitKeysChange([], [mageFullKey], [], [], maps)
    expect(out.outfitKeys).toEqual([mageFullKey])
    expect(out.achievementIds).toEqual([alumniId])
  })

  test('removing full outfit removes linked achievement', () => {
    const out = syncCompendiumOnOutfitKeysChange(
      [mageFullKey],
      [],
      [alumniId],
      [],
      maps,
    )
    expect(out.achievementIds).toEqual([])
  })

  test('non-full tiers do not link achievements', () => {
    const baseKey = mageFullKey.replace(':3', ':0')
    const out = syncCompendiumOnOutfitKeysChange([], [baseKey], [], [], maps)
    expect(out.achievementIds).toEqual([])
  })
})

describe('syncCompendiumOnAchievementIdsChange', () => {
  test('adding achievement adds full outfit key', () => {
    const out = syncCompendiumOnAchievementIdsChange([], [alumniId], [], [], maps)
    expect(out.outfitKeys).toContain(mageFullKey)
  })

  test('removing achievement removes full outfit key', () => {
    const out = syncCompendiumOnAchievementIdsChange(
      [alumniId],
      [],
      [mageFullKey],
      [],
      maps,
    )
    expect(out.outfitKeys).toEqual([])
  })
})

describe('syncCompendiumOnMountIdsChange', () => {
  test('round-trips mount ↔ achievement', () => {
    const mountId = [...maps.mountIdToAchievementId.keys()][0]!
    const ach = maps.mountIdToAchievementId.get(mountId)!
    const added = syncCompendiumOnMountIdsChange([], [mountId], [], [], maps)
    expect(added.achievementIds).toContain(ach)
    const removed = syncCompendiumOnMountIdsChange([mountId], [], [ach], [], maps)
    expect(removed.achievementIds).toEqual([])
  })
})
