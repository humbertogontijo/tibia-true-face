import type { TibiaDataDomainId } from '@tibia-true-face/shared'
import {
  nextBossChancesFetchUtcMs,
  nextRunUtcMsFromDomainSchedule,
} from '@tibia-true-face/shared'
import { fetchWorldsFromTibiaData, tibiaDataDomainSchedules } from '@tibia-true-face/tibia-data'
import type { createDb } from '@tibia-true-face/db'
import { runBossChancesRebuildJob } from './kill-statistics-rebuild'

type Db = ReturnType<typeof createDb>

/**
 * One elephantmq job per package domain (cron + optional migrate bootstrap on `tibia_data_${d}_bootstrap`).
 */
export async function runTibiaDataDomainJob(args: {
  db: Db
  domain: TibiaDataDomainId
}): Promise<Record<string, unknown>> {
  const { db, domain } = args

  let workResult: Record<string, unknown>
  if (domain === 'killstatistics') {
    const boss = await runBossChancesRebuildJob(db)
    workResult = { domain, bossChances: boss }
  } else if (domain === 'world') {
    await fetchWorldsFromTibiaData()
    workResult = { domain, ok: true as const }
  } else {
    workResult = { domain, notImplemented: true as const }
  }

  return {
    ...workResult,
    nextRunAt: new Date(
      domain === 'killstatistics'
        ? nextBossChancesFetchUtcMs()
        : nextRunUtcMsFromDomainSchedule(tibiaDataDomainSchedules[domain]),
    ).toISOString(),
  }
}
