import {
  bazaarJobPriority,
  bazaarQueueName,
  bazaarSharedJobOpts,
  bazaarTaskIdentifiers,
} from '@tibia-true-face/emq-enqueue'
import type { EnqueueJobFunction } from '../emq/enqueue-job'

/**
 * Enqueues exactly one delayed poll. Stable deduplication id prevents duplicate follow-ups if add is retried.
 */
export async function scheduleNextPoll(
  addJob: EnqueueJobFunction,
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
