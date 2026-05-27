import {
  fetchWorldsListHtml,
  parseWorldsOnlineRows,
  worldsListHasUnknownOrOfflineCount,
} from '@tibia-true-face/tibia-official'
import { isWithinBazaarServerSaveBlockout } from '@tibia-true-face/shared'
import type { WorkerJobContext } from '../emq/context'

/**
 * exevo-pan `UpdateAuctions` pre-scrape checks: skip server-save window and offline worlds
 * before any character-trade list HTTP. Worlds fetch errors (403/429) propagate to the worker.
 */
export async function runBazaarPollPreflight(
  ctx: WorkerJobContext,
): Promise<{ ok: true } | { ok: false; skip: string }> {
  if (
    !ctx.config.bazaar.poll.skipServerSaveGuard &&
    isWithinBazaarServerSaveBlockout()
  ) {
    return { ok: false, skip: 'server_save_blockout' }
  }

  if (!ctx.config.bazaar.poll.skipWorldsGuard) {
    const worldsHtml = await fetchWorldsListHtml()
    const worldRows = parseWorldsOnlineRows(worldsHtml)
    if (worldRows.length === 0) {
      return { ok: false, skip: 'worlds_list_empty' }
    }
    if (worldsListHasUnknownOrOfflineCount(worldRows)) {
      return { ok: false, skip: 'offline_servers' }
    }
  }

  return { ok: true }
}
