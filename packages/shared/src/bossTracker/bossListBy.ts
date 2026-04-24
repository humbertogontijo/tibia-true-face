import { sortBossesBy } from './sortBossesBy'
import type { BossStats } from './types'

const POI_SET = new Set<string>([
  'Countess Sorrow',
  'Dracola',
  'Massacre',
  'Mr. Punish',
  'The Imperor',
  'The Handmaiden',
  'The Plasmother',
])

const VAMPIRES_SET = new Set<string>([
  'Arachir the Ancient One',
  'Diblis the Fair',
  'Sir Valorcrest',
  'The Pale Count',
  'Zevelon Duskbringer',
])

const ARCHDEMONS_SET = new Set<string>([
  "Gaz'haragoth",
  'Ferumbras',
  'Ghazbaran',
  'Morgaroth',
  'Morshabaal',
  'Omrafir',
  'Orshabaal',
  'The Abomination',
  'Rotrender',
])

const ROOK_SET = new Set<string>([
  'Apprentice Sheng',
  'Munster',
  'Rottie the Rotworm',
  'Teleskor',
])

export type BossListOption =
  | 'chance'
  | 'recent'
  | 'name'
  | 'POI'
  | 'vampires'
  | 'archdemons'
  | 'rook'
  | 'pinned'

const filterSet =
  (set: Set<string>) =>
  (list: readonly BossStats[]): BossStats[] =>
    list.filter((b) => set.has(b.name)).sort(sortBossesBy.chance)

/**
 * Reorders/filters a boss list for the tracker grid (exevo chip options).
 * For `pinned`, pass a Set of boss names the user has starred.
 */
export function listBosses(
  list: readonly BossStats[],
  option: BossListOption,
  pinnedNames: ReadonlySet<string> = new Set(),
): BossStats[] {
  switch (option) {
    case 'chance':
      return [...list].sort(sortBossesBy.chance)
    case 'recent':
      return [...list].sort(sortBossesBy.recentlyAppeared)
    case 'name':
      return [...list].sort(sortBossesBy.name)
    case 'POI':
      return filterSet(POI_SET)(list)
    case 'vampires':
      return filterSet(VAMPIRES_SET)(list)
    case 'archdemons':
      return filterSet(ARCHDEMONS_SET)(list)
    case 'rook':
      return filterSet(ROOK_SET)(list)
    case 'pinned': {
      if (pinnedNames.size === 0) return []
      return list
        .filter((b) => pinnedNames.has(b.name))
        .sort(sortBossesBy.chance)
    }
    default: {
      const _x: never = option
      return _x
    }
  }
}

export const categorySets = {
  POI: POI_SET,
  vampires: VAMPIRES_SET,
  archdemons: ARCHDEMONS_SET,
  rook: ROOK_SET,
} as const
