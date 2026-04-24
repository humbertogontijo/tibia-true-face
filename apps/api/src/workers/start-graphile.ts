import { createDb } from '@tibiagram/db'
import type { Runner } from 'graphile-worker'
import { graphileBootStaleLockSweepMs } from '../graphile/boot-sweep'
import {
  startGraphileStaleLockSweeper,
  sweepStaleGraphileLocks,
} from '../graphile/lock-support'
import { startBazaarGraphilePool } from './bazaar-pool'
import { startTibiaDataGraphilePool } from './tibia-data-pool'
import { startTibiaWikiGraphilePool } from './tibia-wiki-pool'

/**
 * Bootstraps independent Graphile `run()` workers against the same job table:
 * 1) **Bazaar** — `bazaar_poll` / `bazaar_past_poll` / `bazaar_parse` (default **serial**).
 * 2) **Tibia Data** — one task per Tibia Data API package domain (e.g. `tibia_data_world`, `tibia_data_killstatistics`).
 * 3) **Tibia Wiki** — one task per wiki domain + synthetic `rarity_catalog_rebuild`.
 */
export async function startAllGraphileWorkers(
  databaseUrl: string,
): Promise<Runner[]> {
  await sweepStaleGraphileLocks(databaseUrl, graphileBootStaleLockSweepMs())
  void startGraphileStaleLockSweeper(databaseUrl)

  const db = createDb(databaseUrl)
  const bazaar = await startBazaarGraphilePool({ databaseUrl, db })
  const tibiaData = await startTibiaDataGraphilePool({ databaseUrl, db })
  const tibiaWiki = await startTibiaWikiGraphilePool({ databaseUrl, db })
  return [bazaar, tibiaData, tibiaWiki]
}
