import {
  bossChancesTaskIdentifiers,
  generationJobPriority,
  generationQueueName,
  generationSharedJobOpts,
} from '@tibiagram/worker'
import { bazaarWorkerConfig } from './config'
import type { AddJobFunction } from 'graphile-worker'

/**
 * Schedules the next `boss_chances_rebuild` run. Uses `replace` on `job_key` so only one
 * delayed run is pending.
 */
export async function scheduleNextBossChancesRebuild(
  addJob: AddJobFunction,
): Promise<void> {
  const hours = bazaarWorkerConfig.bossChances.intervalHours
  const runAt = new Date(Date.now() + hours * 60 * 60 * 1000)
  await addJob(
    bossChancesTaskIdentifiers.REBUILD,
    {},
    {
      queueName: generationQueueName,
      runAt,
      jobKey: 'boss_chances_rebuild_scheduled',
      jobKeyMode: 'replace',
      priority: generationJobPriority.BOSS_CHANCES_REBUILD,
      maxAttempts: generationSharedJobOpts.maxAttempts,
    },
  )
}
