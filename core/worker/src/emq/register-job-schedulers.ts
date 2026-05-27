import type { Queue } from 'elephantmq'
import type { EmqJobSchedulerTemplate } from './job-scheduler-templates'

/**
 * Registers elephantmq repeatable rows via {@link import('elephantmq').JobScheduler}.
 *
 * Do not pass `deduplication` on scheduler template opts: the worker pre-advances the
 * next iteration while the current one is still `active`, and elephantmq's
 * `deduplication.replace` only swaps delayed rows — so the next delayed job is never
 * inserted and recurrence stops after the first run. Repeat slots are already unique
 * via `repeat:<schedulerId>:<nextMillis>` job ids.
 */
export async function registerJobSchedulers(
  queue: Queue,
  templates: readonly EmqJobSchedulerTemplate[],
): Promise<void> {
  const scheduler = await queue.jobScheduler
  for (const item of templates) {
    if (item.options.queueName !== queue.name) continue
    const repeatOpts =
      'every' in item
        ? { every: item.every, tz: 'UTC' as const }
        : { pattern: item.pattern, tz: 'UTC' as const }
    await scheduler.upsertJobScheduler(
      item.identifier,
      repeatOpts,
      item.task,
      {},
      {
        attempts: item.options.maxAttempts ?? 3,
        ...(item.options.priority !== undefined
          ? { priority: item.options.priority }
          : {}),
      },
      { override: true },
    )
  }
}
