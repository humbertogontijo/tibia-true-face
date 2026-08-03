import { Hono } from 'hono'
import { z } from 'zod'
import {
  OBSERVER_MAX_MWC_RULES,
  OBSERVER_WEBSITE_CONNECT_URL,
  ensureMiniWorldChangeRules,
  fetchObserverWorlds,
  loginWithAccessToken,
  normalizeObserverAccessToken,
} from 'tibia-observer'
import {
  assignWorldsForConnection,
  deleteObserverConnectionForUser,
  encryptObserverBearer,
  flattenAssignedWorlds,
  getObserverConnectionForUser,
  getObserverCoverageSummary,
  getPreferredWorldsForUser,
  listActiveObserverConnections,
  listKnownWorldNamesFromDb,
  upsertObserverConnection,
} from '@tibia-true-face/db'
import { db } from '../lib/db'
import { requireUser } from '../lib/require-user'

const routes = new Hono()

const connectBodySchema = z.object({
  accessToken: z.string().min(1).max(32),
})

function publicConnection(row: {
  status: string
  worlds: string[]
  lastOkAt: Date | null
  lastError: string | null
  lastRefreshedAt: Date | null
  createdAt: Date
  updatedAt: Date
}) {
  return {
    status: row.status,
    worlds: row.worlds,
    lastOkAt: row.lastOkAt?.toISOString() ?? null,
    lastError: row.lastError,
    lastRefreshedAt: row.lastRefreshedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    websiteConnectUrl: OBSERVER_WEBSITE_CONNECT_URL,
    maxWorlds: OBSERVER_MAX_MWC_RULES,
  }
}

/** Current user's Observer connection (no secrets). */
routes.get('/me/observer', async (c) => {
  const user = await requireUser(c)
  if (!user) return c.json({ error: 'unauthorized' }, 401)

  const row = await getObserverConnectionForUser(db, user.id)
  if (!row || row.status === 'revoked') {
    return c.json(
      {
        connected: false,
        websiteConnectUrl: OBSERVER_WEBSITE_CONNECT_URL,
        maxWorlds: OBSERVER_MAX_MWC_RULES,
      },
      200,
    )
  }
  return c.json({ connected: true, connection: publicConnection(row) }, 200)
})

/** Public-ish coverage for community contribution (auth optional). */
routes.get('/observer/coverage', async (c) => {
  const summary = await getObserverCoverageSummary(db)
  return c.json(summary, 200)
})

/**
 * Exchange a Tibia Observer App Token for a long-lived bearer, assign worlds
 * (prefer user's characters, then fill catalog gaps), store encrypted.
 */
routes.post('/me/observer/connect', async (c) => {
  const user = await requireUser(c)
  if (!user) return c.json({ error: 'unauthorized' }, 401)

  let body: z.infer<typeof connectBodySchema>
  try {
    body = connectBodySchema.parse(await c.req.json())
  } catch {
    return c.json({ error: 'invalid_body' }, 400)
  }

  let accessToken: string
  try {
    accessToken = normalizeObserverAccessToken(body.accessToken)
  } catch {
    return c.json({ error: 'invalid_access_token' }, 400)
  }

  if (!process.env.OBSERVER_TOKEN_ENCRYPTION_KEY?.trim()) {
    console.error('[observer] OBSERVER_TOKEN_ENCRYPTION_KEY is not set')
    return c.json({ error: 'observer_not_configured' }, 503)
  }

  const deviceIdentification = `ttf-${user.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || 'user'}`

  let login
  try {
    login = await loginWithAccessToken({
      accessToken,
      deviceIdentification,
    })
  } catch (err) {
    console.error('[observer] LoginWithAccessToken failed', err)
    return c.json({ error: 'observer_login_failed' }, 400)
  }

  if (!login.bearerToken) {
    return c.json({ error: 'observer_login_failed' }, 400)
  }

  let bearerToken = login.bearerToken
  const preferred = await getPreferredWorldsForUser(db, user.id)
  const active = await listActiveObserverConnections(db)
  const existing = await getObserverConnectionForUser(db, user.id)
  const others = active.filter((a) => a.userId !== user.id)
  const coveredMap = flattenAssignedWorlds(others)
  // Free worlds this user already held so they can keep/reclaim them
  if (existing) {
    for (const w of existing.worlds) {
      coveredMap.delete(w.toLowerCase())
    }
  }
  const coveredByOthers = new Set(coveredMap.keys())

  let catalog: string[] = []
  try {
    const worlds = await fetchObserverWorlds({ bearerToken })
    catalog = worlds
      .map((w) => (typeof w.name === 'string' ? w.name.trim() : ''))
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b))
  } catch (err) {
    console.warn('[observer] fetchWorlds failed; using DB catalog', err)
    catalog = await listKnownWorldNamesFromDb(db)
  }

  const worlds = assignWorldsForConnection({
    preferred,
    catalog,
    coveredByOthers,
    maxSlots: OBSERVER_MAX_MWC_RULES,
  })

  if (worlds.length === 0) {
    return c.json({ error: 'no_worlds_to_assign' }, 409)
  }

  try {
    const ensured = await ensureMiniWorldChangeRules({
      bearerToken,
      worlds,
    })
    bearerToken = ensured.bearerToken
  } catch (err) {
    console.error('[observer] ensureMiniWorldChangeRules failed', err)
    return c.json({ error: 'observer_rules_failed' }, 502)
  }

  let encrypted: string
  try {
    encrypted = await encryptObserverBearer(bearerToken)
  } catch (err) {
    console.error('[observer] encrypt failed', err)
    return c.json({ error: 'observer_not_configured' }, 503)
  }

  const id = crypto.randomUUID()
  await upsertObserverConnection(db, {
    id,
    userId: user.id,
    deviceIdentification,
    bearerTokenEncrypted: encrypted,
    status: 'active',
    worlds,
    lastOkAt: new Date(),
    lastError: null,
    lastRefreshedAt: new Date(),
    rulesEnsuredForSsMs: null,
  })

  const row = await getObserverConnectionForUser(db, user.id)
  return c.json(
    {
      connected: true,
      connection: row ? publicConnection(row) : null,
    },
    200,
  )
})

/** Disconnect and delete stored credentials. */
routes.delete('/me/observer/connect', async (c) => {
  const user = await requireUser(c)
  if (!user) return c.json({ error: 'unauthorized' }, 401)

  const deleted = await deleteObserverConnectionForUser(db, user.id)
  return c.json({ ok: true, deleted }, 200)
})

export { routes as observerRoutes }
