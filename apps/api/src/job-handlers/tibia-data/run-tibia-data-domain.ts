import type { TibiaDataDomainId } from '@tibiagram/shared'
import {
  nextBossChancesFetchUtcMs,
  nextRunUtcMsFromDomainSchedule,
} from '@tibiagram/shared'
import { tibiaDataDomainSchedules } from '@tibiagram/tibia-data'
import { collectWorldNamesFromWorldsResponse, fetchWorldsFromTibiaData } from '@tibiagram/tibia-data'
import {
  tibiaDataJobPriority,
  tibiaDataQueueName,
  tibiaDataSharedJobOpts,
  tibiaDataTaskId,
} from '@tibiagram/worker'
import type { createDb } from '@tibiagram/db'
import type { AddJobFunction } from 'graphile-worker'
import { runBossChancesRebuildJob } from './kill-statistics-rebuild'

type Db = ReturnType<typeof createDb>

export async function runTibiaDataDomainJob(args: {
  db: Db
  domain: TibiaDataDomainId
  addJob: AddJobFunction
}): Promise<void> {
  const { db, domain, addJob } = args

  if (domain === 'killstatistics') {
    const result = await runBossChancesRebuildJob(db)
    console.log(
      `[api-worker] tibia_data killstatistics: worlds=${String(result.worlds)} appearance_rows=${String(result.appearances)} boss_chances=${String(result.chances)}`,
    )
  } else if (domain === 'world') {
    const response = await fetchWorldsFromTibiaData()
    const names = collectWorldNamesFromWorldsResponse(response)
    console.log(
      `[api-worker] tibia_data world: fetched ${String(names.length)} world names`,
    )
  } else {
    console.log(`[api-worker] tibia_data ${domain}: not implemented`)
  }

  const runAtMs =
    domain === 'killstatistics'
      ? nextBossChancesFetchUtcMs()
      : nextRunUtcMsFromDomainSchedule(tibiaDataDomainSchedules[domain])
  const runAt = new Date(runAtMs)

  await addJob(
    tibiaDataTaskId(domain),
    {},
    {
      queueName: tibiaDataQueueName,
      runAt,
      jobKey: `tibia_data_${domain}_schedule`,
      jobKeyMode: 'replace' as const,
      priority:
        domain === 'killstatistics'
          ? tibiaDataJobPriority.KILL_STATISTICS
          : tibiaDataJobPriority.DEFAULT,
      maxAttempts: tibiaDataSharedJobOpts.maxAttempts,
    },
  )
}
