import {
  fetchWorldsListHtml,
  logTibiaOfficialBazaarHttpBlocked,
  parseWorldsOnlineRows,
  worldsListHasUnknownOrOfflineCount,
} from '@tibia-true-face/tibia-official'
import { isWithinBazaarServerSaveBlockout } from '@tibia-true-face/shared'
import type { WorkerJobContext } from '../emq/context'
import { logBazaarPollGuardFailure } from '../emq/worker-log'

export async function assertPollGuardsOk(
  ctx: WorkerJobContext,
): Promise<{ ok: true } | { ok: false; skip: string }> {
  if (
    !ctx.config.bazaar.poll.skipServerSaveGuard &&
    isWithinBazaarServerSaveBlockout()
  ) {
    return { ok: false, skip: 'server_save_blockout' }
  }

  if (!ctx.config.bazaar.poll.skipWorldsGuard) {
    try {
      const worldsHtml = await fetchWorldsListHtml()
      const worldRows = parseWorldsOnlineRows(worldsHtml)
      if (worldRows.length === 0) {
        return { ok: false, skip: 'worlds_list_empty' }
      }
      if (worldsListHasUnknownOrOfflineCount(worldRows)) {
        return { ok: false, skip: 'offline_servers' }
      }
    } catch (error) {
      logBazaarPollGuardFailure({
        skip: 'worlds_list_failed',
        phase: 'worlds_list',
        error,
      })
      logTibiaOfficialBazaarHttpBlocked(error)
      return { ok: false, skip: 'worlds_list_failed' }
    }
  }

  return { ok: true }
}
