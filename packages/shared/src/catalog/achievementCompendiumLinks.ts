import {
  achievementSlugForStorage,
  normalizeAchievementTitleForSlug,
} from '../achievementSlug'
import {
  resolveAchievementCatalogEntry,
  resolveAchievementCatalogEntryById,
} from './achievementCatalogLookup'
import { outfitRarityFilterLookKeyFromWikiRow } from './outfitRaritySlug'
import {
  bazaarMountRaritySlug,
  type MountCatalogEntry,
  type OutfitCatalogEntry,
  type PublicWikiCatalog,
} from './wikiCatalogTypes'

export const OUTFIT_FULL_ADDON_TIER = 3 as const

export type AchievementCompendiumLinkMaps = {
  /** Filter-tier slug `lookKey:3` → Tibia client achievement id. */
  outfitFullKeyToAchievementId: ReadonlyMap<string, string>
  achievementIdToOutfitFullKeys: ReadonlyMap<string, readonly string[]>
  /** Bazaar mount filter id → Tibia client achievement id. */
  mountIdToAchievementId: ReadonlyMap<string, string>
  achievementIdToMountIds: ReadonlyMap<string, readonly string[]>
}

function sortedUnique(values: Iterable<string>): string[] {
  return [...new Set([...values].filter(Boolean))].sort((a, b) => a.localeCompare(b))
}

function pushMapList(map: Map<string, string[]>, key: string, value: string) {
  const prev = map.get(key)
  if (prev) {
    if (!prev.includes(value)) prev.push(value)
  } else {
    map.set(key, [value])
  }
}

function resolveAchievementIdFromWikiTitle(
  catalog: PublicWikiCatalog,
  rawTitle: string,
): string | null {
  const title = rawTitle.trim()
  if (!title || title.toLowerCase() === 'none' || title.toLowerCase() === 'unknown') {
    return null
  }
  const norm = normalizeAchievementTitleForSlug(title)
  const slug = achievementSlugForStorage(norm)
  const entry = resolveAchievementCatalogEntry(catalog, slug)
  return entry?.achievementId?.trim() ?? null
}

/** Maps full-outfit (tier 3) bazaar keys and mount ids to linked achievement ids. */
export function buildAchievementCompendiumLinkMaps(
  catalog: Pick<PublicWikiCatalog, 'outfits' | 'mounts' | 'achievements'>,
): AchievementCompendiumLinkMaps {
  const outfitFullKeyToAchievementId = new Map<string, string>()
  const achievementIdToOutfitFullKeys = new Map<string, string[]>()
  const mountIdToAchievementId = new Map<string, string>()
  const achievementIdToMountIds = new Map<string, string[]>()

  for (const outfit of catalog.outfits) {
    linkOutfitRow(outfit, catalog, outfitFullKeyToAchievementId, achievementIdToOutfitFullKeys)
  }

  for (const mount of catalog.mounts) {
    linkMountRow(mount, catalog, mountIdToAchievementId, achievementIdToMountIds)
  }

  for (const [k, v] of achievementIdToOutfitFullKeys) {
    achievementIdToOutfitFullKeys.set(k, sortedUnique(v))
  }
  for (const [k, v] of achievementIdToMountIds) {
    achievementIdToMountIds.set(k, sortedUnique(v))
  }

  return {
    outfitFullKeyToAchievementId,
    achievementIdToOutfitFullKeys,
    mountIdToAchievementId,
    achievementIdToMountIds,
  }
}

function linkOutfitRow(
  outfit: OutfitCatalogEntry,
  catalog: Pick<PublicWikiCatalog, 'achievements'>,
  outfitFullKeyToAchievementId: Map<string, string>,
  achievementIdToOutfitFullKeys: Map<string, string[]>,
) {
  const achievementTitle = outfit.achievement?.trim()
  if (!achievementTitle) return
  const achievementId = resolveAchievementIdFromWikiTitle(catalog as PublicWikiCatalog, achievementTitle)
  if (!achievementId) return
  const lookKey = outfitRarityFilterLookKeyFromWikiRow(outfit)
  if (!lookKey) return
  const fullKey = `${lookKey}:${OUTFIT_FULL_ADDON_TIER}`
  outfitFullKeyToAchievementId.set(fullKey, achievementId)
  pushMapList(achievementIdToOutfitFullKeys, achievementId, fullKey)
}

function linkMountRow(
  mount: MountCatalogEntry,
  catalog: Pick<PublicWikiCatalog, 'achievements'>,
  mountIdToAchievementId: Map<string, string>,
  achievementIdToMountIds: Map<string, string[]>,
) {
  const achievementTitle = mount.achievement?.trim()
  if (!achievementTitle) return
  const achievementId = resolveAchievementIdFromWikiTitle(catalog as PublicWikiCatalog, achievementTitle)
  if (!achievementId) return
  const mountId = bazaarMountRaritySlug(mount)
  if (!mountId) return
  mountIdToAchievementId.set(mountId, achievementId)
  pushMapList(achievementIdToMountIds, achievementId, mountId)
}

export function isOutfitFullAddonFilterKey(key: string): boolean {
  const i = key.lastIndexOf(':')
  if (i < 0) return false
  return key.slice(i + 1) === String(OUTFIT_FULL_ADDON_TIER)
}

function diffAddedRemoved(prev: readonly string[], next: readonly string[]) {
  const p = new Set(prev)
  const n = new Set(next)
  const added: string[] = []
  const removed: string[] = []
  for (const v of n) if (!p.has(v)) added.push(v)
  for (const v of p) if (!n.has(v)) removed.push(v)
  return { added, removed }
}

function linkedOutfitFullKeysForAchievements(
  ids: Iterable<string>,
  maps: AchievementCompendiumLinkMaps,
): string[] {
  const out: string[] = []
  for (const id of ids) {
    out.push(...(maps.achievementIdToOutfitFullKeys.get(id) ?? []))
  }
  return sortedUnique(out)
}

function linkedMountIdsForAchievements(
  ids: Iterable<string>,
  maps: AchievementCompendiumLinkMaps,
): string[] {
  const out: string[] = []
  for (const id of ids) {
    out.push(...(maps.achievementIdToMountIds.get(id) ?? []))
  }
  return sortedUnique(out)
}

function linkedAchievementsForOutfitFullKeys(
  keys: Iterable<string>,
  maps: AchievementCompendiumLinkMaps,
): string[] {
  const out: string[] = []
  for (const key of keys) {
    if (!isOutfitFullAddonFilterKey(key)) continue
    const id = maps.outfitFullKeyToAchievementId.get(key)
    if (id) out.push(id)
  }
  return sortedUnique(out)
}

function linkedAchievementsForMountIds(
  mountIds: Iterable<string>,
  maps: AchievementCompendiumLinkMaps,
): string[] {
  const out: string[] = []
  for (const mountId of mountIds) {
    const id = maps.mountIdToAchievementId.get(mountId)
    if (id) out.push(id)
  }
  return sortedUnique(out)
}

/** Sync linked outfit full keys + mount ids when achievement ids change. */
export function syncCompendiumOnAchievementIdsChange(
  prevAchievementIds: readonly string[],
  nextAchievementIds: readonly string[],
  outfitKeys: readonly string[],
  mountIds: readonly string[],
  maps: AchievementCompendiumLinkMaps | null,
): { achievementIds: string[]; outfitKeys: string[]; mountIds: string[] } {
  const achievementIds = sortedUnique(nextAchievementIds)
  if (!maps) {
    return { achievementIds, outfitKeys: sortedUnique(outfitKeys), mountIds: sortedUnique(mountIds) }
  }

  const { added, removed } = diffAddedRemoved(prevAchievementIds, achievementIds)
  let nextOutfitKeys = sortedUnique(outfitKeys)
  let nextMountIds = sortedUnique(mountIds)

  for (const id of added) {
    nextOutfitKeys = sortedUnique([
      ...nextOutfitKeys,
      ...(maps.achievementIdToOutfitFullKeys.get(id) ?? []),
    ])
    nextMountIds = sortedUnique([
      ...nextMountIds,
      ...(maps.achievementIdToMountIds.get(id) ?? []),
    ])
  }

  for (const id of removed) {
    const outfitToDrop = new Set(maps.achievementIdToOutfitFullKeys.get(id) ?? [])
    const mountToDrop = new Set(maps.achievementIdToMountIds.get(id) ?? [])
    const keepOutfits = linkedOutfitFullKeysForAchievements(achievementIds, maps)
    const keepMounts = linkedMountIdsForAchievements(achievementIds, maps)
    nextOutfitKeys = nextOutfitKeys.filter(
      (k) => !outfitToDrop.has(k) || keepOutfits.includes(k),
    )
    nextMountIds = nextMountIds.filter(
      (mountId) => !mountToDrop.has(mountId) || keepMounts.includes(mountId),
    )
  }

  return {
    achievementIds,
    outfitKeys: sortedUnique(nextOutfitKeys),
    mountIds: sortedUnique(nextMountIds),
  }
}
/** Sync linked achievement ids + mount ids when trade outfit keys change (tier 3 only). */
export function syncCompendiumOnOutfitKeysChange(
  prevOutfitKeys: readonly string[],
  nextOutfitKeys: readonly string[],
  achievementIds: readonly string[],
  mountIds: readonly string[],
  maps: AchievementCompendiumLinkMaps | null,
): { achievementIds: string[]; outfitKeys: string[]; mountIds: string[] } {
  const outfitKeys = sortedUnique(nextOutfitKeys)
  if (!maps) {
    return {
      achievementIds: sortedUnique(achievementIds),
      outfitKeys,
      mountIds: sortedUnique(mountIds),
    }
  }

  const prevFull = prevOutfitKeys.filter(isOutfitFullAddonFilterKey)
  const nextFull = outfitKeys.filter(isOutfitFullAddonFilterKey)
  const { added, removed } = diffAddedRemoved(prevFull, nextFull)

  let nextAchievementIds = sortedUnique(achievementIds)
  for (const key of added) {
    const id = maps.outfitFullKeyToAchievementId.get(key)
    if (id) nextAchievementIds = sortedUnique([...nextAchievementIds, id])
  }
  for (const key of removed) {
    const id = maps.outfitFullKeyToAchievementId.get(key)
    if (!id) continue
    const stillLinked = linkedAchievementsForOutfitFullKeys(nextFull, maps)
    if (!stillLinked.includes(id)) {
      nextAchievementIds = nextAchievementIds.filter((x) => x !== id)
    }
  }

  return {
    achievementIds: nextAchievementIds,
    outfitKeys,
    mountIds: sortedUnique(mountIds),
  }
}

/** Sync linked achievement ids (+ outfit full keys via achievement sync) when mount ids change. */
export function syncCompendiumOnMountIdsChange(
  prevMountIds: readonly string[],
  nextMountIds: readonly string[],
  achievementIds: readonly string[],
  outfitKeys: readonly string[],
  maps: AchievementCompendiumLinkMaps | null,
): { achievementIds: string[]; outfitKeys: string[]; mountIds: string[] } {
  const mountIds = sortedUnique(nextMountIds)
  if (!maps) {
    return {
      achievementIds: sortedUnique(achievementIds),
      outfitKeys: sortedUnique(outfitKeys),
      mountIds,
    }
  }

  const { added, removed } = diffAddedRemoved(prevMountIds, mountIds)
  let nextAchievementIds = sortedUnique(achievementIds)

  for (const mountId of added) {
    const id = maps.mountIdToAchievementId.get(mountId)
    if (id) nextAchievementIds = sortedUnique([...nextAchievementIds, id])
  }
  for (const mountId of removed) {
    const id = maps.mountIdToAchievementId.get(mountId)
    if (!id) continue
    const stillLinked = linkedAchievementsForMountIds(mountIds, maps)
    if (!stillLinked.includes(id)) {
      nextAchievementIds = nextAchievementIds.filter((x) => x !== id)
    }
  }

  return syncCompendiumOnAchievementIdsChange(
    achievementIds,
    nextAchievementIds,
    outfitKeys,
    mountIds,
    maps,
  )
}
