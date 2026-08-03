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
  decryptObserverBearer,
  deleteObserverConnectionForUser,
  encryptObserverBearer,
  flattenAssignedWorlds,
  getAllMiniWorldChangeStates,
  getObserverConnectionForUser,
  getObserverCoverageSummary,
  getPreferredWorldsForUser,
  listActiveObserverConnections,
  listKnownWorldNamesFromDb,
  mergeWorldCatalogs,
  resolveObserverWorldSelection,
  updateObserverConnectionWorlds,
  upsertObserverConnection,
  type ObserverConnectionRow,
} from '@tibia-true-face/db'
import { worldNamesMatchingPredicates } from '@tibia-true-face/tibia-data'
import { db } from '../lib/db'
import { requireUser } from '../lib/require-user'

const routes = new Hono()

const connectBodySchema = z.object({
  accessToken: z.string().min(1).max(32),
  /** Optional manual world pick; otherwise auto-assign from preferred + gaps. */
  worlds: z.array(z.string().min(1).max(64)).max(OBSERVER_MAX_MWC_RULES).optional(),
})

const worldsBodySchema = z.object({
  worlds: z.array(z.string().min(1).max(64)).min(1).max(OBSERVER_MAX_MWC_RULES),
})

type PublicConnection = {
  status: string
  worlds: string[]
  lastOkAt: string | null
  lastError: string | null
  lastRefreshedAt: string | null
  createdAt: string
  updatedAt: string
  websiteConnectUrl: string
  maxWorlds: number
}

type TrackedWorldStateDto = {
  worldName: string
  activeTitles: string[]
  bootDetectedAt: string | null
  observedAt: string | null
  maxNotificationId: number
}

function publicConnection(row: {
  status: string
  worlds: string[]
  lastOkAt: Date | null
  lastError: string | null
  lastRefreshedAt: Date | null
  createdAt: Date
  updatedAt: Date
}): PublicConnection {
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

async function coveredKeysByOthers(
  userId: string,
  existing?: ObserverConnectionRow | null,
): Promise<Set<string>> {
  const active = await listActiveObserverConnections(db)
  const others = active.filter((a) => a.userId !== userId)
  const coveredMap = flattenAssignedWorlds(others)
  if (existing) {
    for (const w of existing.worlds) {
      coveredMap.delete(w.toLowerCase())
    }
  }
  return new Set(coveredMap.keys())
}

async function buildWorldCatalog(
  preferred: string[],
  existingWorlds: string[] = [],
  observerCatalog: string[] = [],
  extra: string[] = [],
): Promise<string[]> {
  const known = await listKnownWorldNamesFromDb(db)
  const gameWorlds = worldNamesMatchingPredicates({})
  return mergeWorldCatalogs(
    preferred,
    existingWorlds,
    observerCatalog,
    known,
    gameWorlds,
    extra,
  )
}

async function trackedWorldStatesFor(
  worlds: string[],
  allStates: Awaited<ReturnType<typeof getAllMiniWorldChangeStates>>,
): Promise<TrackedWorldStateDto[]> {
  if (worlds.length === 0) return []
  const byKey = new Map(allStates.map((s) => [s.worldName.toLowerCase(), s]))
  return worlds.map((worldName) => {
    const row = byKey.get(worldName.toLowerCase())
    return {
      worldName,
      activeTitles: row?.activeTitles ?? [],
      bootDetectedAt: row?.bootDetectedAt?.toISOString() ?? null,
      observedAt: row?.observedAt?.toISOString() ?? null,
      maxNotificationId: row?.maxNotificationId ?? 0,
    }
  })
}

async function observerPayloadForUser(userId: string) {
  const row = await getObserverConnectionForUser(db, userId)
  const preferred = await getPreferredWorldsForUser(db, userId)
  const existingWorlds =
    row && row.status !== 'revoked' ? row.worlds : []
  const coveredByOthers = await coveredKeysByOthers(userId, row)
  const active = await listActiveObserverConnections(db)
  const communityCovered = [...flattenAssignedWorlds(active).values()].sort((a, b) =>
    a.localeCompare(b),
  )
  const mwcStates = await getAllMiniWorldChangeStates(db)
  const mwcWorldNames = mwcStates
    .map((s) => s.worldName)
    .filter((name) => name && name !== '*')
  const catalog = await buildWorldCatalog(
    preferred,
    existingWorlds,
    [],
    [...communityCovered, ...mwcWorldNames],
  )
  const unavailableWorlds = catalog.filter((w) => coveredByOthers.has(w.toLowerCase()))

  if (!row || row.status === 'revoked') {
    return {
      connected: false as const,
      websiteConnectUrl: OBSERVER_WEBSITE_CONNECT_URL,
      maxWorlds: OBSERVER_MAX_MWC_RULES,
      preferredWorlds: preferred,
      catalog,
      unavailableWorlds,
      communityCoveredWorlds: communityCovered,
    }
  }

  const trackedWorlds = await trackedWorldStatesFor(row.worlds, mwcStates)
  return {
    connected: true as const,
    connection: publicConnection(row),
    preferredWorlds: preferred,
    catalog,
    unavailableWorlds,
    communityCoveredWorlds: communityCovered,
    trackedWorlds,
  }
}

/** Current user's Observer connection + world catalog / live tracked state (no secrets). */
routes.get('/me/observer', async (c) => {
  const user = await requireUser(c)
  if (!user) return c.json({ error: 'unauthorized' }, 401)

  return c.json(await observerPayloadForUser(user.id), 200)
})

/** Public-ish coverage for community contribution (auth optional). */
routes.get('/observer/coverage', async (c) => {
  const summary = await getObserverCoverageSummary(db)
  return c.json(
    {
      coveredCount: summary.coveredCount,
      activeConnections: summary.activeConnections,
      bootDetectedToday: summary.bootDetectedToday,
      coveredWorlds: summary.coveredWorlds,
      raidCoveredWorlds: summary.raidCoveredWorlds,
      boosts: {
        available: summary.boosts.available,
        observedAt: summary.boosts.observedAt?.toISOString() ?? null,
        boostedCreatureName: summary.boosts.boostedCreatureName,
        boostedBossName: summary.boosts.boostedBossName,
      },
      worlds: summary.worlds.map((w) => ({
        worldName: w.worldName,
        mwcTracked: w.mwcTracked,
        raidTracked: w.raidTracked,
        bootDetectedAt: w.bootDetectedAt?.toISOString() ?? null,
        mwcObservedAt: w.mwcObservedAt?.toISOString() ?? null,
        raidObservedAt: w.raidObservedAt?.toISOString() ?? null,
      })),
    },
    200,
  )
})

/**
 * Exchange a Tibia Observer App Token for a long-lived bearer, assign worlds
 * (optional manual list, else prefer user's characters then fill catalog gaps), store encrypted.
 * Always configures **all** MWC catalog events for the selected worlds.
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
  const existing = await getObserverConnectionForUser(db, user.id)
  const coveredByOthers = await coveredKeysByOthers(user.id, existing)

  let observerCatalog: string[] = []
  try {
    const worlds = await fetchObserverWorlds({ bearerToken })
    observerCatalog = worlds
      .map((w) => (typeof w.name === 'string' ? w.name.trim() : ''))
      .filter(Boolean)
  } catch (err) {
    console.warn('[observer] fetchWorlds failed; using DB catalog', err)
  }

  const catalog = await buildWorldCatalog(preferred, existing?.worlds ?? [], observerCatalog)

  let worlds: string[]
  if (body.worlds && body.worlds.length > 0) {
    const resolved = resolveObserverWorldSelection({
      requested: body.worlds,
      catalog,
      coveredByOthers,
      maxSlots: OBSERVER_MAX_MWC_RULES,
    })
    if (!resolved.ok) {
      return c.json(
        {
          error: resolved.error,
          detail: resolved.detail ?? null,
        },
        resolved.error === 'world_taken' ? 409 : 400,
      )
    }
    worlds = resolved.worlds
  } else {
    worlds = assignWorldsForConnection({
      preferred,
      catalog,
      coveredByOthers,
      maxSlots: OBSERVER_MAX_MWC_RULES,
    })
  }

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

  return c.json(await observerPayloadForUser(user.id), 200)
})

/**
 * Reconfigure tracked worlds for the current connection.
 * Always pushes full MWC catalog rules for the selected worlds (all events).
 */
routes.patch('/me/observer/worlds', async (c) => {
  const user = await requireUser(c)
  if (!user) return c.json({ error: 'unauthorized' }, 401)

  let body: z.infer<typeof worldsBodySchema>
  try {
    body = worldsBodySchema.parse(await c.req.json())
  } catch {
    return c.json({ error: 'invalid_body' }, 400)
  }

  if (!process.env.OBSERVER_TOKEN_ENCRYPTION_KEY?.trim()) {
    return c.json({ error: 'observer_not_configured' }, 503)
  }

  const row = await getObserverConnectionForUser(db, user.id)
  if (!row || row.status === 'revoked') {
    return c.json({ error: 'not_connected' }, 404)
  }

  const preferred = await getPreferredWorldsForUser(db, user.id)
  const coveredByOthers = await coveredKeysByOthers(user.id, row)

  let bearerToken: string
  try {
    bearerToken = await decryptObserverBearer(row.bearerTokenEncrypted)
  } catch (err) {
    console.error('[observer] decrypt failed', err)
    return c.json({ error: 'observer_not_configured' }, 503)
  }

  let observerCatalog: string[] = []
  try {
    const worlds = await fetchObserverWorlds({ bearerToken })
    observerCatalog = worlds
      .map((w) => (typeof w.name === 'string' ? w.name.trim() : ''))
      .filter(Boolean)
  } catch (err) {
    console.warn('[observer] fetchWorlds failed on worlds update; using DB catalog', err)
  }

  const catalog = await buildWorldCatalog(preferred, row.worlds, observerCatalog)

  const resolved = resolveObserverWorldSelection({
    requested: body.worlds,
    catalog,
    coveredByOthers,
    maxSlots: OBSERVER_MAX_MWC_RULES,
  })
  if (!resolved.ok) {
    return c.json(
      {
        error: resolved.error,
        detail: resolved.detail ?? null,
      },
      resolved.error === 'world_taken' ? 409 : 400,
    )
  }

  try {
    const ensured = await ensureMiniWorldChangeRules({
      bearerToken,
      worlds: resolved.worlds,
    })
    bearerToken = ensured.bearerToken
  } catch (err) {
    console.error('[observer] ensureMiniWorldChangeRules failed on worlds update', err)
    return c.json({ error: 'observer_rules_failed' }, 502)
  }

  let encrypted: string | undefined
  try {
    encrypted = await encryptObserverBearer(bearerToken)
  } catch (err) {
    console.error('[observer] encrypt failed', err)
    return c.json({ error: 'observer_not_configured' }, 503)
  }

  await updateObserverConnectionWorlds(db, row.id, resolved.worlds, {
    bearerTokenEncrypted: encrypted,
  })

  return c.json(await observerPayloadForUser(user.id), 200)
})

/** Disconnect and delete stored credentials. */
routes.delete('/me/observer/connect', async (c) => {
  const user = await requireUser(c)
  if (!user) return c.json({ error: 'unauthorized' }, 401)

  const deleted = await deleteObserverConnectionForUser(db, user.id)
  return c.json({ ok: true, deleted }, 200)
})

export { routes as observerRoutes }
