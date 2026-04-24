import { rebuildRarityCatalog } from '@tibiagram/db'
import {
  bazaarSharedJobOpts,
  rarityCatalogQueueName,
  rarityCatalogTaskIdentifiers,
} from '@tibiagram/worker'
import type { BazaarWorkerCtx } from '../../graphile/context'

export async function runRarityCatalogRebuildJob(ctx: BazaarWorkerCtx): Promise<void> {
  if (ctx.config.rarityCatalog.skip) {
    return
  }

  const start = Date.now()
  console.error('[api-worker] rarity-catalog-rebuild: starting …')
  await rebuildRarityCatalog(ctx.db)
  console.error(
    `[api-worker] rarity-catalog-rebuild: done in ${((Date.now() - start) / 1000).toFixed(1)}s`,
  )

  const hours = ctx.config.rarityCatalog.intervalHours
  const runAt = new Date(Date.now() + Math.max(1, hours) * 60 * 60 * 1000)
  await ctx.addJob(rarityCatalogTaskIdentifiers.REBUILD, {}, {
    queueName: rarityCatalogQueueName,
    runAt,
    jobKey: 'rarity_catalog_rebuild_scheduler',
    jobKeyMode: 'replace',
    maxAttempts: bazaarSharedJobOpts.maxAttempts,
  })
}
