import type { Queue } from 'elephantmq'
import type { EmqJobSchedulerTemplate } from './job-scheduler-templates'

/**
 * Registers elephantmq repeatable rows via {@link import('elephantmq').JobScheduler}.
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
        ...('every' in item && item.options.jobKey
          ? {
              deduplication: {
                id: item.options.jobKey,
                ...(item.options.jobKeyMode === 'replace' ? { replace: true } : {}),
              },
            }
          : {}),
      },
      { override: true },
    )
  }
}
