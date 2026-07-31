import type { TibiaDataDomainId } from '@tibia-true-face/shared'
import { nextRunUtcMsFromDomainSchedule } from '@tibia-true-face/shared'
import { fetchWorldsFromTibiaData, tibiaDataDomainSchedules } from '@tibia-true-face/tibia-data'
import type { createDb } from '@tibia-true-face/db'
import { killStatisticsTaskIdentifiers } from '../../kill-statistics-queue'

type Db = ReturnType<typeof createDb>

/**
 * One elephantmq job per package domain (cron + optional migrate bootstrap on `tibia_data_${d}_bootstrap`).
 * Kill statistics runs on the `kill_statistics` queue (see `kill-statistics/pool.ts`).
 */
export async function runTibiaDataDomainJob(args: {
  db: Db
  domain: TibiaDataDomainId
}): Promise<Record<string, unknown>> {
  const { db: _db, domain } = args

  let workResult: Record<string, unknown>
  if (domain === 'killstatistics') {
    throw new Error(
      `killstatistics moved to kill_statistics queue (${killStatisticsTaskIdentifiers.REBUILD}); drain legacy tibia_data_killstatistics jobs`,
    )
  } else if (domain === 'world') {
    await fetchWorldsFromTibiaData()
    workResult = { domain, ok: true as const }
  } else {
    workResult = { domain, notImplemented: true as const }
  }

  return {
    ...workResult,
    nextRunAt: new Date(
      nextRunUtcMsFromDomainSchedule(tibiaDataDomainSchedules[domain]),
    ).toISOString(),
  }
}
