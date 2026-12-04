import {
  importRarityCatalogFromBazaarData,
  rebuildRarityCatalog,
} from '@tibia-true-face/db'
import type { WorkerJobContext } from '../../emq/context'

/**
 * Prefer the public tibia-bazaar-data rarity warehouse when enabled
 * (`BAZAAR_DATA_RARITY_URL` unset still uses the default GitHub raw URL unless
 * `BAZAAR_RARITY_SOURCE=local`).
 */
export async function runRarityCatalogRebuildJob(
  ctx: WorkerJobContext,
): Promise<
  | { ok: true; source: 'bazaar-data'; populationN: number; rows: number }
  | { ok: true; source: 'local' }
  | { skipped: true; reason: string }
> {
  if (ctx.config.rarityCatalog.skip) {
    return { skipped: true, reason: 'rarity_catalog_skip' }
  }

  const source = (process.env.BAZAAR_RARITY_SOURCE ?? 'bazaar-data').trim().toLowerCase()
  if (source !== 'local') {
    try {
      const result = await importRarityCatalogFromBazaarData(ctx.db)
      console.log(
        `[rarity] imported bazaar-data population=${result.populationN} rows=${result.rows}`,
      )
      return { ok: true as const, source: 'bazaar-data', ...result }
    } catch (err) {
      console.warn('[rarity] bazaar-data import failed; falling back to local rebuild', err)
    }
  }

  await rebuildRarityCatalog(ctx.db)
  return { ok: true as const, source: 'local' }
}
