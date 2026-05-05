import tibiaDataWorlds from '../generated/v1/worlds'
import type { TibiaDataWorldListEntry } from './worlds'

/** Tibia Data worlds list: `battleye_date` drives green vs yellow icon (`release` = green). */
export type WorldMeta = {
  name: string
  battleyeDate: string
  transferType: string
}

/** Green BattleEye icon: Tibia Data marks these worlds with `battleye_date: "release"`. */
export function isBattleyeGreenByDate(battleyeDate: string | null | undefined): boolean {
  return battleyeDate === 'release'
}

/** Tibia Data `transfer_type` values seen in generated snapshots (extend as API evolves). */
export const BAZAAR_TRANSFER_TYPE_FILTERS = ['regular', 'blocked', 'locked'] as const
export type BazaarTransferTypeFilter = (typeof BAZAAR_TRANSFER_TYPE_FILTERS)[number]

const transferTypeAlias = {
  block: 'blocked',
} as const satisfies Record<string, BazaarTransferTypeFilter>

/**
 * Normalizes a single URL/query token for transfer type filters (`block` → `blocked`).
 * Returns `null` if not an allowed value.
 */
export function normalizeTransferTypeFilterToken(raw: string): BazaarTransferTypeFilter | null {
  const t = raw.trim().toLowerCase()
  if (t in transferTypeAlias) {
    return transferTypeAlias[t as keyof typeof transferTypeAlias]
  }
  if (t === 'regular' || t === 'blocked' || t === 'locked') {
    return t
  }
  return null
}

let cachedEntries: TibiaDataWorldListEntry[] | null = null

function allWorldEntries(): TibiaDataWorldListEntry[] {
  if (cachedEntries) return cachedEntries
  const w = tibiaDataWorlds.worlds
  cachedEntries = [...w.regular_worlds, ...(w.tournament_worlds ?? [])]
  return cachedEntries
}

function normWorldKey(world: string): string {
  return world.trim().toLocaleLowerCase('en-US')
}

export function lookupWorldMetaByAuctionWorld(
  world: string | null | undefined,
): WorldMeta | null {
  if (world == null || !world.trim()) return null
  const key = normWorldKey(world)
  for (const e of allWorldEntries()) {
    if (normWorldKey(e.name) === key) {
      return {
        name: e.name,
        battleyeDate: e.battleye_date,
        transferType: e.transfer_type,
      }
    }
  }
  return null
}

/**
 * World names from the generated snapshot matching **all** supplied predicates.
 * OR semantics inside `transferTypes` when it contains multiple values.
 *
 * `battleyeDateRelease`: when `true`, only worlds with `battleye_date === 'release'` (green);
 * when `false`, only worlds where `battleye_date !== 'release'` (yellow).
 */
export function worldNamesMatchingPredicates(predicates: {
  battleyeDateRelease?: boolean
  transferTypes?: ReadonlySet<string>
}): string[] {
  const { battleyeDateRelease, transferTypes } = predicates
  const entries = allWorldEntries()
  const names: string[] = []
  for (const e of entries) {
    if (battleyeDateRelease !== undefined) {
      const isRelease = e.battleye_date === 'release'
      if (battleyeDateRelease !== isRelease) continue
    }
    if (transferTypes !== undefined && transferTypes.size > 0) {
      if (!transferTypes.has(e.transfer_type)) continue
    }
    names.push(e.name)
  }
  return names
}
