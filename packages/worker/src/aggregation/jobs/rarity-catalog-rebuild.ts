import { rebuildRarityCatalog } from '@tibia-true-face/db'
import type { WorkerJobContext } from '../../emq/context'

export async function runRarityCatalogRebuildJob(
  ctx: WorkerJobContext,
): Promise<{ ok: true } | { skipped: true; reason: string }> {
  if (ctx.config.rarityCatalog.skip) {
    return { skipped: true, reason: 'rarity_catalog_skip' }
  }

  await rebuildRarityCatalog(ctx.db)
  return { ok: true as const }
}
