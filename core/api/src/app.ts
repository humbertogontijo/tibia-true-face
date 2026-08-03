import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { auth } from './lib/auth'
import { rateLimit } from './lib/rateLimit'
import { bazaarRoutes } from './routes/bazaar'
import { statisticsRoutes } from './routes/statistics'
import { charactersRoutes } from './routes/characters'
import { internalRoutes } from './routes/internal'
import { bossChancesRoutes } from './routes/boss-chances'
import { wikiRoutes } from './routes/wiki'
import { miniWorldChangesRoutes } from './routes/mini-world-changes'
import { observerRoutes } from './routes/observer'
import { raidsRoutes } from './routes/raids'
import { boostsRoutes } from './routes/boosts'

/** JSON + auth surface mounted at `/api/*` (standalone Bun and Next `hono/vercel`). */
const api = new Hono()

if (process.env.NODE_ENV === 'production' && !process.env.CORS_ORIGIN?.trim()) {
  throw new Error('CORS_ORIGIN must be set in production')
}

api.use(
  '*',
  cors({
    origin: process.env.CORS_ORIGIN ?? 'http://localhost:3000',
    allowMethods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
  }),
)

const authRateLimit = rateLimit({ windowMs: 60_000, max: 60, keySuffix: 'auth' })
const writeRateLimit = rateLimit({ windowMs: 60_000, max: 30, keySuffix: 'write' })
const readRateLimit = rateLimit({ windowMs: 60_000, max: 120, keySuffix: 'read' })

api.all('/auth/*', authRateLimit, (c) => auth.handler(c.req.raw))

api.get('/health', (c) => c.json({ ok: true }))

api.use('/bazaar/*', readRateLimit)
api.use('/characters/*', readRateLimit)
api.use('/statistics/*', readRateLimit)
api.use('/boss-chances/*', readRateLimit)
api.use('/mini-world-changes', readRateLimit)
api.use('/raids', readRateLimit)
api.use('/boosts', readRateLimit)
api.use('/observer/*', readRateLimit)
api.use('/me/observer', readRateLimit)
api.use('/me/observer/*', writeRateLimit)
api.use('/wiki/*', readRateLimit)
api.use('/internal/*', writeRateLimit)

api.route('/', bazaarRoutes)
api.route('/', statisticsRoutes)
api.route('/', charactersRoutes)
api.route('/', internalRoutes)
api.route('/', bossChancesRoutes)
api.route('/', miniWorldChangesRoutes)
api.route('/', raidsRoutes)
api.route('/', boostsRoutes)
api.route('/', observerRoutes)
api.route('/', wikiRoutes)

api.onError((err, c) => {
  if (err instanceof SyntaxError || err.message.includes('JSON')) {
    return c.json({ error: 'invalid_json' }, 400)
  }
  console.error('[api]', err)
  return c.json({ error: 'internal_error' }, 500)
})

const app = new Hono()
app.route('/api', api)

export { app }
