import {
  fetchWorldsListHtml,
  parseWorldsOnlineRows,
  worldsListHasUnknownOrOfflineCount,
} from '@tibiagram/tibia-official'
import { isWithinBazaarServerSaveBlockout } from '@tibiagram/shared'
import type { BazaarWorkerCtx } from '../graphile/context'

export async function assertPollGuardsOk(
  ctx: BazaarWorkerCtx,
  logPrefix: string,
): Promise<{ ok: true } | { ok: false; skip: string }> {
  if (
    !ctx.config.poll.skipServerSaveGuard &&
    isWithinBazaarServerSaveBlockout()
  ) {
    console.log(`[${logPrefix}] skip: server_save_blockout`)
    return { ok: false, skip: 'server_save_blockout' }
  }

  if (!ctx.config.poll.skipWorldsGuard) {
    try {
      const worldsHtml = await fetchWorldsListHtml()
      const worldRows = parseWorldsOnlineRows(worldsHtml)
      if (worldRows.length === 0) {
        console.warn(`[${logPrefix}] skip: worlds_list_empty`)
        return { ok: false, skip: 'worlds_list_empty' }
      }
      if (worldsListHasUnknownOrOfflineCount(worldRows)) {
        console.warn(
          `[${logPrefix}] skip: offline_or_unknown_server_count`,
        )
        return { ok: false, skip: 'offline_servers' }
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      console.warn(`[${logPrefix}] skip: worlds_list_failed`, msg)
      return { ok: false, skip: 'worlds_list_failed' }
    }
  }

  return { ok: true }
}
