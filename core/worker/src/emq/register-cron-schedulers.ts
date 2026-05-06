import type { Queue } from 'elephantmq'
import type { ScraperCronItem } from './scraper-cron-items'

/**
 * Registers elephantmq repeatable schedules for cron rows targeting {@link Queue.name}.
 */
export async function registerEmqCronSchedulers(
  queue: Queue,
  items: readonly ScraperCronItem[],
): Promise<void> {
  const scheduler = await queue.jobScheduler
  for (const item of items) {
    if (item.options.queueName !== queue.name) continue
    const repeatOpts =
      'repeatEveryMs' in item
        ? { every: item.repeatEveryMs, tz: 'UTC' as const }
        : { pattern: item.match, tz: 'UTC' as const }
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
        ...('repeatEveryMs' in item && item.options.jobKey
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
