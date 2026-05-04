import { Hono } from 'hono'
import { asc, eq } from 'drizzle-orm'
import { applyFeroxaToChances, type BossChances } from '@tibia-true-face/shared'
import { bossChances } from '@tibia-true-face/db/schema'
import { db } from '../lib/db'

const routes = new Hono()

/**
 * All worlds with stored boss chance rows (A–Z). `GET /boss-chances` avoids clashing
 * with `/boss-chances/:world` when the world name is literally `worlds`.
 */
routes.get('/boss-chances', async (c) => {
  const rows = await db
    .select({ worldName: bossChances.worldName })
    .from(bossChances)
    .orderBy(asc(bossChances.worldName))
  return c.json(
    { worlds: rows.map((r) => r.worldName) },
    200,
  )
})

/**
 * Exevo-shaped `BossChances` for one world, with live Feroxa patch applied.
 */
routes.get('/boss-chances/:world', async (c) => {
  const world = decodeURIComponent(c.req.param('world') ?? '')
  if (!world) {
    return c.json({ error: 'Invalid world' }, 400)
  }
  const row = await db
    .select()
    .from(bossChances)
    .where(eq(bossChances.worldName, world))
    .limit(1)
  if (row.length === 0) {
    return c.json({ error: 'Not found' }, 404)
  }
  const raw = row[0]!.payload as BossChances
  const withFeroxa = applyFeroxaToChances(
    { ...raw, server: world },
    true,
    new Date(),
  )
  return c.json(withFeroxa, 200)
})

export { routes as bossChancesRoutes }
