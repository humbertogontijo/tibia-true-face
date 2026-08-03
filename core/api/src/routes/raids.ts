import { Hono } from 'hono'
import { getAllRaidStates } from '@tibia-true-face/db'
import { db } from '../lib/db'

const routes = new Hono()

/**
 * Public list of announced raids per world (from community Observer connections).
 */
routes.get('/raids', async (c) => {
  const rows = await getAllRaidStates(db)
  const worlds = rows.map((r) => ({
    worldName: r.worldName,
    announcements: r.announcements,
    observedAt: r.observedAt.toISOString(),
  }))
  return c.json({ worlds }, 200)
})

export { routes as raidsRoutes }
