import { and, eq, isNotNull, ne, sql } from 'drizzle-orm'
import {
  decryptSecret,
  encryptSecret,
  requireSecretKey,
} from '@tibia-true-face/shared'
import type { Db } from './index'
import {
  characterData,
  characters,
  observerConnection,
  type ObserverConnectionStatus,
  userCharacters,
} from './schema'
import { getAllMiniWorldChangeStates } from './miniWorldChangeState'

export type ObserverConnectionRow = {
  id: string
  userId: string
  deviceIdentification: string
  bearerTokenEncrypted: string
  status: ObserverConnectionStatus
  worlds: string[]
  lastOkAt: Date | null
  lastError: string | null
  lastRefreshedAt: Date | null
  rulesEnsuredForSsMs: number | null
  createdAt: Date
  updatedAt: Date
}

export type ResolvedObserverWorldSource = {
  connectionId: string
  worldName: string
  bearerToken: string
}

function encryptionKey(): string {
  return requireSecretKey(
    process.env.OBSERVER_TOKEN_ENCRYPTION_KEY,
    'OBSERVER_TOKEN_ENCRYPTION_KEY',
  )
}

export async function encryptObserverBearer(bearerToken: string): Promise<string> {
  return encryptSecret(bearerToken, encryptionKey())
}

export async function decryptObserverBearer(encrypted: string): Promise<string> {
  return decryptSecret(encrypted, encryptionKey())
}

export async function listActiveObserverConnections(
  db: Db,
): Promise<ObserverConnectionRow[]> {
  const rows = await db
    .select()
    .from(observerConnection)
    .where(eq(observerConnection.status, 'active'))
  return rows.map((r) => ({
    id: r.id,
    userId: r.userId,
    deviceIdentification: r.deviceIdentification,
    bearerTokenEncrypted: r.bearerTokenEncrypted,
    status: r.status,
    worlds: r.worlds ?? [],
    lastOkAt: r.lastOkAt,
    lastError: r.lastError,
    lastRefreshedAt: r.lastRefreshedAt,
    rulesEnsuredForSsMs: r.rulesEnsuredForSsMs,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  }))
}

export async function getObserverConnectionForUser(
  db: Db,
  userId: string,
): Promise<ObserverConnectionRow | null> {
  const [row] = await db
    .select()
    .from(observerConnection)
    .where(eq(observerConnection.userId, userId))
    .limit(1)
  if (!row) return null
  return {
    id: row.id,
    userId: row.userId,
    deviceIdentification: row.deviceIdentification,
    bearerTokenEncrypted: row.bearerTokenEncrypted,
    status: row.status,
    worlds: row.worlds ?? [],
    lastOkAt: row.lastOkAt,
    lastError: row.lastError,
    lastRefreshedAt: row.lastRefreshedAt,
    rulesEnsuredForSsMs: row.rulesEnsuredForSsMs,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}

export async function getObserverConnectionById(
  db: Db,
  id: string,
): Promise<ObserverConnectionRow | null> {
  const [row] = await db
    .select()
    .from(observerConnection)
    .where(eq(observerConnection.id, id))
    .limit(1)
  if (!row) return null
  return {
    id: row.id,
    userId: row.userId,
    deviceIdentification: row.deviceIdentification,
    bearerTokenEncrypted: row.bearerTokenEncrypted,
    status: row.status,
    worlds: row.worlds ?? [],
    lastOkAt: row.lastOkAt,
    lastError: row.lastError,
    lastRefreshedAt: row.lastRefreshedAt,
    rulesEnsuredForSsMs: row.rulesEnsuredForSsMs,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}

/** All worlds currently claimed by active community connections. lower → display. */
export function flattenAssignedWorlds(
  connections: readonly { worlds: string[] }[],
): Map<string, string> {
  const map = new Map<string, string>()
  for (const c of connections) {
    for (const w of c.worlds) {
      const key = w.toLowerCase()
      if (!map.has(key)) map.set(key, w)
    }
  }
  return map
}

/** Resolve bearer + connection id for a world (first active community connection). */
export async function resolveObserverSourceForWorld(
  db: Db,
  worldName: string,
): Promise<ResolvedObserverWorldSource | null> {
  const key = worldName.trim().toLowerCase()
  if (!key) return null

  const active = await listActiveObserverConnections(db)
  for (const c of active) {
    const match = c.worlds.find((w) => w.toLowerCase() === key)
    if (!match) continue
    try {
      const bearerToken = await decryptObserverBearer(c.bearerTokenEncrypted)
      return {
        connectionId: c.id,
        worldName: match,
        bearerToken,
      }
    } catch (err) {
      console.error(`[observer-connection] decrypt failed id=${c.id}`, err)
      continue
    }
  }
  return null
}

/** Worlds preferred by verified user characters (from character_data.world). */
export async function getPreferredWorldsForUser(
  db: Db,
  userId: string,
): Promise<string[]> {
  const rows = await db
    .select({ world: characterData.world })
    .from(userCharacters)
    .innerJoin(characters, eq(userCharacters.characterId, characters.id))
    .innerJoin(characterData, eq(characters.characterDataId, characterData.id))
    .where(
      and(eq(userCharacters.userId, userId), isNotNull(userCharacters.verifiedAt)),
    )

  const seen = new Set<string>()
  const out: string[] = []
  for (const r of rows) {
    const w = r.world?.trim()
    if (!w) continue
    const key = w.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(w)
  }
  return out
}

/**
 * Greedy assign up to `maxSlots` worlds: prefer `preferred`, then fill from `catalog`.
 * Skip worlds already covered by other connections.
 */
export function assignWorldsForConnection(args: {
  preferred: string[]
  catalog: string[]
  coveredByOthers: Set<string>
  maxSlots?: number
}): string[] {
  const max = args.maxSlots ?? 5
  const out: string[] = []
  const used = new Set<string>()

  const tryAdd = (world: string) => {
    const key = world.trim()
    if (!key) return
    const low = key.toLowerCase()
    if (used.has(low) || args.coveredByOthers.has(low)) return
    used.add(low)
    out.push(key)
  }

  for (const w of args.preferred) {
    if (out.length >= max) break
    tryAdd(w)
  }
  for (const w of args.catalog) {
    if (out.length >= max) break
    tryAdd(w)
  }
  return out
}

export async function upsertObserverConnection(
  db: Db,
  row: {
    id: string
    userId: string
    deviceIdentification: string
    bearerTokenEncrypted: string
    status?: ObserverConnectionStatus
    worlds: string[]
    lastOkAt?: Date | null
    lastError?: string | null
    lastRefreshedAt?: Date | null
    rulesEnsuredForSsMs?: number | null
  },
): Promise<void> {
  const now = new Date()
  await db
    .insert(observerConnection)
    .values({
      id: row.id,
      userId: row.userId,
      deviceIdentification: row.deviceIdentification,
      bearerTokenEncrypted: row.bearerTokenEncrypted,
      status: row.status ?? 'active',
      worlds: row.worlds,
      lastOkAt: row.lastOkAt ?? now,
      lastError: row.lastError ?? null,
      lastRefreshedAt: row.lastRefreshedAt ?? now,
      rulesEnsuredForSsMs: row.rulesEnsuredForSsMs ?? null,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [observerConnection.userId],
      set: {
        id: row.id,
        deviceIdentification: row.deviceIdentification,
        bearerTokenEncrypted: row.bearerTokenEncrypted,
        status: row.status ?? 'active',
        worlds: row.worlds,
        lastOkAt: row.lastOkAt ?? now,
        lastError: row.lastError ?? null,
        lastRefreshedAt: row.lastRefreshedAt ?? now,
        rulesEnsuredForSsMs: row.rulesEnsuredForSsMs ?? null,
        updatedAt: now,
      },
    })
}

export async function updateObserverConnectionBearer(
  db: Db,
  id: string,
  bearerTokenEncrypted: string,
): Promise<void> {
  await db
    .update(observerConnection)
    .set({
      bearerTokenEncrypted,
      lastRefreshedAt: new Date(),
      lastOkAt: new Date(),
      lastError: null,
      status: 'active',
      updatedAt: new Date(),
    })
    .where(eq(observerConnection.id, id))
}

export async function markObserverConnectionAuthFailed(
  db: Db,
  id: string,
  message: string,
): Promise<void> {
  await db
    .update(observerConnection)
    .set({
      status: 'auth_failed',
      lastError: message.slice(0, 500),
      updatedAt: new Date(),
    })
    .where(eq(observerConnection.id, id))
}

export async function markObserverConnectionOk(
  db: Db,
  id: string,
  opts?: { rulesEnsuredForSsMs?: number; bearerTokenEncrypted?: string },
): Promise<void> {
  await db
    .update(observerConnection)
    .set({
      lastOkAt: new Date(),
      lastError: null,
      status: 'active',
      ...(opts?.rulesEnsuredForSsMs != null
        ? { rulesEnsuredForSsMs: opts.rulesEnsuredForSsMs }
        : {}),
      ...(opts?.bearerTokenEncrypted != null
        ? {
            bearerTokenEncrypted: opts.bearerTokenEncrypted,
            lastRefreshedAt: new Date(),
          }
        : {}),
      updatedAt: new Date(),
    })
    .where(eq(observerConnection.id, id))
}

export async function revokeObserverConnection(
  db: Db,
  userId: string,
): Promise<boolean> {
  const result = await db
    .update(observerConnection)
    .set({
      status: 'revoked',
      worlds: [],
      bearerTokenEncrypted: '',
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(observerConnection.userId, userId),
        ne(observerConnection.status, 'revoked'),
      ),
    )
    .returning({ id: observerConnection.id })
  return result.length > 0
}

export async function deleteObserverConnectionForUser(
  db: Db,
  userId: string,
): Promise<boolean> {
  const result = await db
    .delete(observerConnection)
    .where(eq(observerConnection.userId, userId))
    .returning({ id: observerConnection.id })
  return result.length > 0
}

export async function getObserverCoverageSummary(db: Db): Promise<{
  coveredWorlds: string[]
  activeConnections: number
  bootDetectedToday: number
  coveredCount: number
}> {
  const active = await listActiveObserverConnections(db)
  const covered = flattenAssignedWorlds(active)
  const coveredWorlds = [...covered.values()].sort((a, b) => a.localeCompare(b))

  const states = await getAllMiniWorldChangeStates(db)
  const bootDetectedToday = states.filter((s) => s.bootDetectedAt != null).length

  return {
    coveredWorlds,
    activeConnections: active.length,
    bootDetectedToday,
    coveredCount: coveredWorlds.length,
  }
}

/** Distinct non-empty world names from character_data (catalog fallback). */
export async function listKnownWorldNamesFromDb(db: Db): Promise<string[]> {
  const rows = await db
    .selectDistinct({ world: characterData.world })
    .from(characterData)
    .where(and(isNotNull(characterData.world), sql`trim(${characterData.world}) <> ''`))
  const seen = new Set<string>()
  const out: string[] = []
  for (const r of rows) {
    const w = r.world?.trim()
    if (!w) continue
    const key = w.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(w)
  }
  return out.sort((a, b) => a.localeCompare(b))
}
