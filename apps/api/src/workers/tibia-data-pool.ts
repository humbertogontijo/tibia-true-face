import type { createDb } from '@tibiagram/db'
import { TIBIA_DATA_DOMAIN_IDS, type TibiaDataDomainId } from '@tibiagram/shared'
import { run, type JobHelpers, type Runner } from 'graphile-worker'
import { tibiaDataTaskId } from '@tibiagram/worker'
import { withGraphileLockHeartbeat } from '../graphile/lock-support'
import { graphileTibiaDataPoolConcurrency } from '../graphile/pool-concurrency'
import { runTibiaDataDomainJob } from '../job-handlers/tibia-data/run-tibia-data-domain'

function logTibiaDataPoolBanner(concurrency: number, domains: number): void {
  console.log(
    `[api-worker] graphile tibia-data pool: tasks=[${TIBIA_DATA_DOMAIN_IDS.map(tibiaDataTaskId).join('|')}] concurrency=${String(concurrency)} queue=tibia_data domains=${String(domains)}`,
  )
}

/**
 * One Graphile `task_identifier` per Tibia **Data API** package domain.
 */
export async function startTibiaDataGraphilePool(args: {
  databaseUrl: string
  db: ReturnType<typeof createDb>
}): Promise<Runner> {
  const { databaseUrl, db } = args
  const conc = graphileTibiaDataPoolConcurrency()
  logTibiaDataPoolBanner(conc, TIBIA_DATA_DOMAIN_IDS.length)

  const taskList: Record<string, (p: unknown, h: JobHelpers) => Promise<void>> = {}
  for (const domain of TIBIA_DATA_DOMAIN_IDS) {
    const d = domain
    const id = tibiaDataTaskId(d)
    taskList[id] = async (_payload: unknown, helpers: JobHelpers) =>
      withGraphileLockHeartbeat(helpers, async () => {
        await runTibiaDataDomainJob({
          db,
          domain: d as TibiaDataDomainId,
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
