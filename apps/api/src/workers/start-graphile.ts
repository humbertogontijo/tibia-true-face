import { createDb } from '@tibiagram/db'
import type { Runner } from 'graphile-worker'
import { graphileBootStaleLockSweepMs } from '../graphile/boot-sweep'
import {
  startGraphileStaleLockSweeper,
  sweepStaleGraphileLocks,
} from '../graphile/lock-support'
import { startBazaarGraphilePool } from './bazaar-pool'
import { startGenerationGraphilePool } from './generation-pool'

/**
 * Bootstraps two independent Graphile `run()` workers against the same job table:
 * 1) **Bazaar** — `bazaar_poll` / `bazaar_past_poll` / `bazaar_parse` (default **serial**).
 * 2) **Generation** — rarity + boss chances (default **concurrency 2**).
 */
export async function startAllGraphileWorkers(
  databaseUrl: string,
): Promise<Runner[]> {
  await sweepStaleGraphileLocks(databaseUrl, graphileBootStaleLockSweepMs())
  void startGraphileStaleLockSweeper(databaseUrl)

  const db = createDb(databaseUrl)
  const bazaar = await startBazaarGraphilePool({ databaseUrl, db })
  const generation = await startGenerationGraphilePool({ databaseUrl, db })
  return [bazaar, generation]
}
