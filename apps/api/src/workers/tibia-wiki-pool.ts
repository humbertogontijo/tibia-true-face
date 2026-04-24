import type { createDb } from '@tibiagram/db'
import { TIBIA_WIKI_DOMAIN_IDS, type TibiaWikiDomainId } from '@tibiagram/shared'
import { run, type JobHelpers, type Runner } from 'graphile-worker'
import { rarityCatalogTaskIdentifiers, tibiaWikiTaskId } from '@tibiagram/worker'
import { bazaarWorkerConfig } from '../graphile/config'
import type { BazaarWorkerCtx } from '../graphile/context'
import { withGraphileLockHeartbeat } from '../graphile/lock-support'
import { graphileTibiaWikiPoolConcurrency } from '../graphile/pool-concurrency'
import { runRarityCatalogRebuildJob } from '../job-handlers/tibia-wiki/rarity-catalog-rebuild'
import { runTibiaWikiDomainJob } from '../job-handlers/tibia-wiki/run-tibia-wiki-domain'

function logTibiaWikiPoolBanner(concurrency: number): void {
  const wikiTasks = TIBIA_WIKI_DOMAIN_IDS.map(tibiaWikiTaskId).join('|')
  console.log(
    `[api-worker] graphile tibia-wiki pool: domainTasks=${wikiTasks}|${rarityCatalogTaskIdentifiers.REBUILD} concurrency=${String(concurrency)} queue=tibia_wiki`,
  )
}

/**
 * TibiaWiki package domains (7) + synthetic **rarity** rebuild.
 */
export async function startTibiaWikiGraphilePool(args: {
  databaseUrl: string
  db: ReturnType<typeof createDb>
}): Promise<Runner> {
  const { databaseUrl, db } = args
  const conc = graphileTibiaWikiPoolConcurrency()
  logTibiaWikiPoolBanner(conc)

  const taskList: Record<string, (p: unknown, h: JobHelpers) => Promise<void>> = {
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
  }

  for (const domain of TIBIA_WIKI_DOMAIN_IDS) {
    const d = domain
    const id = tibiaWikiTaskId(d)
    taskList[id] = async (_payload: unknown, helpers: JobHelpers) =>
      withGraphileLockHeartbeat(helpers, async () => {
        await runTibiaWikiDomainJob({
          _db: db,
          domain: d as TibiaWikiDomainId,
          addJob: helpers.addJob,
        })
      })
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
