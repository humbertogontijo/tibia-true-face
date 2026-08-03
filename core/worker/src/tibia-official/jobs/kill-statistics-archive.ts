/**
 * @deprecated Cooperative EMQ archive ticks are replaced by migrate-time
 * {@link runBossChancesMigration}. Leftover queue jobs drain as no-ops.
 */
import type { Queue } from 'elephantmq'
import type { createDb } from '@tibia-true-face/db'

type Db = ReturnType<typeof createDb>

/**
 * Drain path for `bazaar_kill_statistics_archive` rows still in the queue.
 */
export async function runBossChancesArchiveBackfillJob(
  _db: Db,
  _killStatisticsQueue: Queue,
): Promise<{
  skip: string
  processed: number
  remaining: number
  complete: boolean
}> {
  return {
    skip: 'moved_to_boss_chances_migrate',
    processed: 0,
    remaining: 0,
    complete: true,
  }
}
