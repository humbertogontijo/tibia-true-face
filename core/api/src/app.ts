import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { auth } from './lib/auth'
import { bazaarRoutes } from './routes/bazaar'
import { statisticsRoutes } from './routes/statistics'
import { charactersRoutes } from './routes/characters'
import { internalRoutes } from './routes/internal'
import { bossChancesRoutes } from './routes/boss-chances'
import { wikiRoutes } from './routes/wiki'

/** JSON + auth surface mounted at `/api/*` (standalone Bun and Next `hono/vercel`). */
const api = new Hono()

api.use(
  '*',
  cors({
    origin: process.env.CORS_ORIGIN ?? 'http://localhost:3000',
    allowMethods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
  }),
)

api.all('/auth/*', (c) => auth.handler(c.req.raw))

api.get('/health', (c) => c.json({ ok: true }))

api.route('/', bazaarRoutes)
api.route('/', statisticsRoutes)
api.route('/', charactersRoutes)
api.route('/', internalRoutes)
api.route('/', bossChancesRoutes)
api.route('/', wikiRoutes)

const app = new Hono()
app.route('/api', api)

export { app }
