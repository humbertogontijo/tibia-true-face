import {
  bazaarJobPriority,
  bazaarQueueName,
  bazaarSharedJobOpts,
  bazaarTaskIdentifiers,
} from '@tibiagram/worker'
import type { AddJobFunction } from 'graphile-worker'

/**
 * Enqueues exactly one delayed poll. Stable `job_key` prevents duplicate follow-ups if add is retried.
 */
export async function scheduleNextPoll(
  addJob: AddJobFunction,
  intervalMinutes: number,
): Promise<void> {
  const runAt = new Date(Date.now() + intervalMinutes * 60 * 1000)
  await addJob(bazaarTaskIdentifiers.POLL, {}, {
    queueName: bazaarQueueName,
    runAt,
    jobKey: 'bazaar_poll_scheduled',
    jobKeyMode: 'replace',
    priority: bazaarJobPriority.POLL,
    maxAttempts: bazaarSharedJobOpts.maxAttempts,
  })
}
