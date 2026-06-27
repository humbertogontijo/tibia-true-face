import { isWithinBazaarServerSaveBlockout } from '@tibia-true-face/shared'
import type { WorkerJobContext } from '../emq/context'

/** Local server-save window only — no Tibia HTTP (worlds preflight removed). */
export function runBazaarPollServerSaveGate(
  ctx: WorkerJobContext,
): { ok: true } | { ok: false; skip: string } {
  if (
    !ctx.config.bazaar.poll.skipServerSaveGuard &&
    isWithinBazaarServerSaveBlockout()
  ) {
    return { ok: false, skip: 'server_save_blockout' }
  }
  return { ok: true }
}
