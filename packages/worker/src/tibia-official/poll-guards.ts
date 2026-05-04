import {
  fetchWorldsListHtml,
  parseWorldsOnlineRows,
  worldsListHasUnknownOrOfflineCount,
} from '@tibia-true-face/tibia-official'
import { isWithinBazaarServerSaveBlockout } from '@tibia-true-face/shared'
import type { WorkerJobContext } from '../emq/context'

export async function assertPollGuardsOk(
  ctx: WorkerJobContext,
): Promise<{ ok: true } | { ok: false; skip: string }> {
  if (
    !ctx.config.poll.skipServerSaveGuard &&
    isWithinBazaarServerSaveBlockout()
  ) {
    return { ok: false, skip: 'server_save_blockout' }
  }

  if (!ctx.config.poll.skipWorldsGuard) {
    try {
      const worldsHtml = await fetchWorldsListHtml()
      const worldRows = parseWorldsOnlineRows(worldsHtml)
      if (worldRows.length === 0) {
        return { ok: false, skip: 'worlds_list_empty' }
      }
      if (worldsListHasUnknownOrOfflineCount(worldRows)) {
        return { ok: false, skip: 'offline_servers' }
      }
    } catch {
      return { ok: false, skip: 'worlds_list_failed' }
    }
  }

  return { ok: true }
}
