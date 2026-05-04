import { rebuildPointStats } from '@tibia-true-face/db'
import type { WorkerJobContext } from '../../emq/context'

export async function runPointStatsRebuildJob(
  ctx: WorkerJobContext,
): Promise<{ ok: true } | { skipped: true; reason: string }> {
  if (ctx.config.pointStats.skip) {
    return { skipped: true, reason: 'point_stats_skip' }
  }
  await rebuildPointStats(ctx.db)
  return { ok: true as const }
}
