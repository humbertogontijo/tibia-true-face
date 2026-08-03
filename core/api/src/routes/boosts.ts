import { Hono } from 'hono'
import { getDailyBoosts } from '@tibia-true-face/db'
import { db } from '../lib/db'

const routes = new Hono()

/**
 * Global daily boosted creature + boss (same on every world).
 */
routes.get('/boosts', async (c) => {
  const row = await getDailyBoosts(db)
  if (!row) {
    return c.json(
      {
        boostedCreature: null,
        boostedBoss: null,
        observedAt: null,
      },
      200,
    )
  }
  return c.json(
    {
      boostedCreature: row.boostedCreatureName
        ? {
            name: row.boostedCreatureName,
            fileName: row.boostedCreatureFileName,
          }
        : null,
      boostedBoss: row.boostedBossName
        ? {
            name: row.boostedBossName,
            fileName: row.boostedBossFileName,
          }
        : null,
      observedAt: row.observedAt.toISOString(),
    },
    200,
  )
})

export { routes as boostsRoutes }
