import type { TibiaDataDomainId } from '@tibia-true-face/shared'
import { nextRunUtcMsFromDomainSchedule } from '@tibia-true-face/shared'
import { fetchWorldsFromTibiaData, tibiaDataDomainSchedules } from '@tibia-true-face/tibia-data'
import type { createDb } from '@tibia-true-face/db'
import { tibiaOfficialTaskIdentifiers } from '@tibia-true-face/emq-enqueue'

type Db = ReturnType<typeof createDb>

/**
 * One elephantmq job per package domain (cron + optional migrate bootstrap on `tibia_data_${d}_bootstrap`).
 * Kill statistics runs on the `tibia_official` queue (see `tibia-official/jobs/kill-statistics-rebuild.ts`).
 */
export async function runTibiaDataDomainJob(args: {
  db: Db
  domain: TibiaDataDomainId
}): Promise<Record<string, unknown>> {
  const { db: _db, domain } = args

  let workResult: Record<string, unknown>
  if (domain === 'killstatistics') {
    throw new Error(
      `killstatistics moved to tibia_official queue (${tibiaOfficialTaskIdentifiers.killStatistics.REBUILD}); drain legacy tibia_data_killstatistics jobs`,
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
