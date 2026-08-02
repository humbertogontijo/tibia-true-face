import type { DeduplicationOptions, JobsOptions, Queue } from 'elephantmq'
import type { EmqJobSchedulerTemplate } from './job-scheduler-templates'

/**
 * Registers elephantmq repeatable rows via {@link import('elephantmq').JobScheduler}.
 *
 * Scheduler templates may set `deduplication` with `keepLastIfActive: true` so long-running
 * ticks (e.g. bazaar poll) never overlap. Do **not** use `deduplication.replace` on schedulers:
 * pre-advance while active only swaps delayed rows and recurrence can stall after one run.
 */
export async function registerJobSchedulers(
  queue: Queue,
  templates: readonly EmqJobSchedulerTemplate[],
): Promise<void> {
  const scheduler = await queue.jobScheduler
  for (const item of templates) {
    if (item.options.queueName !== queue.name) continue
    const tz = item.tz ?? 'UTC'
    const repeatOpts =
      'every' in item
        ? { every: item.every, tz }
        : { pattern: item.pattern, tz }
    const templateOpts: {
      attempts: number
      priority?: number
      deduplication?: DeduplicationOptions
      backoff?: JobsOptions['backoff']
    } = {
      attempts: item.options.maxAttempts ?? 3,
      ...(item.options.priority !== undefined
        ? { priority: item.options.priority }
        : {}),
      ...(item.deduplication ? { deduplication: item.deduplication } : {}),
      ...(item.options.backoff ? { backoff: item.options.backoff } : {}),
    }
    await scheduler.upsertJobScheduler(
      item.identifier,
      repeatOpts,
      item.task,
      {},
      templateOpts,
      { override: true },
    )
  }
}
