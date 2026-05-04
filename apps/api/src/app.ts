import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { auth } from './lib/auth'
import { bazaarRoutes } from './routes/bazaar'
import { statisticsRoutes } from './routes/statistics'
import { charactersRoutes } from './routes/characters'
import { internalRoutes } from './routes/internal'
import { bossChancesRoutes } from './routes/boss-chances'

const app = new Hono()

app.use(
  '*',
  cors({
    origin: process.env.CORS_ORIGIN ?? 'http://localhost:3000',
    allowMethods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
  }),
)

app.all('/api/auth/*', (c) => auth.handler(c.req.raw))

app.get('/health', (c) => c.json({ ok: true }))

app.route('/', bazaarRoutes)
app.route('/', statisticsRoutes)
app.route('/', charactersRoutes)
app.route('/', internalRoutes)
app.route('/', bossChancesRoutes)

export { app }
