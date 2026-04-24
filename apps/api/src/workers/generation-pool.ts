import type { createDb } from '@tibiagram/db'
import { run, type JobHelpers, type Runner } from 'graphile-worker'
import {
  bossChancesTaskIdentifiers,
  rarityCatalogTaskIdentifiers,
} from '@tibiagram/worker'
import { bazaarWorkerConfig } from '../graphile/config'
import type { BazaarWorkerCtx } from '../graphile/context'
import { graphileGenerationPoolConcurrency } from '../graphile/pool-concurrency'
import { withGraphileLockHeartbeat } from '../graphile/lock-support'
import { scheduleNextBossChancesRebuild } from '../graphile/schedule-boss-chances-rebuild'
import { runBossChancesRebuildJob } from '../job-handlers/generation/boss-chances-rebuild'
import { runRarityCatalogRebuildJob } from '../job-handlers/generation/rarity-catalog-rebuild'

function logGenerationPoolBanner(concurrency: number): void {
  const rch = bazaarWorkerConfig.rarityCatalog.intervalHours
  const bch = bazaarWorkerConfig.bossChances.intervalHours
  console.log(
    `[api-worker] graphile generation pool tasks=${rarityCatalogTaskIdentifiers.REBUILD}|${bossChancesTaskIdentifiers.REBUILD} concurrency=${String(concurrency)} queues=rarity_catalog|generation`,
  )
  console.log(
    `[api-worker] rarity_catalog everyHours=${rch} skipRarityCatalog=${bazaarWorkerConfig.rarityCatalog.skip} · boss_chances everyHours=${bch} skipBossChancesBootstrap=${bazaarWorkerConfig.bossChances.skipBootstrap}`,
  )
}

/**
 * Graphile pool for **non-bazaar** maintenance: rarity catalog + boss chance snapshots.
 * Separate from {@link startBazaarGraphilePool} so this work can run **concurrently** with
 * bazaar and (by default) with **two** slots so rarity and boss jobs can overlap.
 */
export async function startGenerationGraphilePool(args: {
  databaseUrl: string
  db: ReturnType<typeof createDb>
}): Promise<Runner> {
  const { databaseUrl, db } = args
  const conc = graphileGenerationPoolConcurrency()
  logGenerationPoolBanner(conc)

  const taskList = {
    [rarityCatalogTaskIdentifiers.REBUILD]: async (
      _payload: unknown,
      helpers: JobHelpers,
    ) =>
      withGraphileLockHeartbeat(helpers, async () => {
        const ctx: BazaarWorkerCtx = {
          db,
          config: bazaarWorkerConfig,
          addJob: helpers.addJob,
        }
        await runRarityCatalogRebuildJob(ctx)
      }),

    [bossChancesTaskIdentifiers.REBUILD]: async (
      _payload: unknown,
      helpers: JobHelpers,
    ) =>
      withGraphileLockHeartbeat(helpers, async () => {
        const result = await runBossChancesRebuildJob(db)
        console.log(
          `[api-worker] boss_chances_rebuild: worlds=${String(result.worlds)} appearance_rows=${String(result.appearances)} boss_chances=${String(result.chances)}`,
        )
        await scheduleNextBossChancesRebuild(helpers.addJob)
      }),
  }

  return await run(
    {
      connectionString: databaseUrl,
      concurrency: conc,
      taskList,
      noHandleSignals: true,
      minResetLockedInterval: 120_000,
      maxResetLockedInterval: 300_000,
    },
    undefined,
    [],
  )
}
