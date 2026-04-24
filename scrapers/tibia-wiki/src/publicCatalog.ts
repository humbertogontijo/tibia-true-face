import achievements from '../generated/v1/achievements'
import bestiary from '../generated/v1/bestiary'
import bosstiary from '../generated/v1/bosstiary'
import items from '../generated/v1/items'
import mounts from '../generated/v1/mounts'
import outfits from '../generated/v1/outfits'
import quests from '../generated/v1/quests'

import { buildWikiCatalog, toPublicCatalog } from './buildCatalog'
import type { PublicWikiCatalog } from './types'

let cached: PublicWikiCatalog | undefined

/** Lazily built catalog from `generated/v1` (committed in the repo; refresh via workers / manual update). */
export function getPublicWikiCatalog(): PublicWikiCatalog {
  if (cached) return cached
  cached = toPublicCatalog(
    buildWikiCatalog({ achievements, bestiary, bosstiary, outfits, mounts, items, quests }),
  )
  return cached
}
