import { Hono } from 'hono'
import {
  getAllMiniWorldChangeStates,
  MWC_GLOBAL_WORLD_SENTINEL,
} from '@tibia-true-face/db'
import { db } from '../lib/db'

const routes = new Hono()

/**
 * Public list of stored mini world change state (active titles + boot detection).
 * Omits the global `*` sentinel used for achievement enrichment.
 */
routes.get('/mini-world-changes', async (c) => {
  const rows = await getAllMiniWorldChangeStates(db)
  const worlds = rows
    .filter((r) => r.worldName !== MWC_GLOBAL_WORLD_SENTINEL)
    .map((r) => ({
      worldName: r.worldName,
      activeTitles: r.activeTitles,
      notifications: r.notifications,
      maxNotificationId: r.maxNotificationId,
      bootDetectedAt: r.bootDetectedAt?.toISOString() ?? null,
      observedAt: r.observedAt.toISOString(),
    }))
  return c.json({ worlds }, 200)
})

export { routes as miniWorldChangesRoutes }
