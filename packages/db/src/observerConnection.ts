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
import { getDailyBoosts } from './dailyBoosts'
import { getAllMiniWorldChangeStates } from './miniWorldChangeState'
import { getAllRaidStates } from './raidState'

export type ObserverConnectionRow = {
  id: string
  userId: string
  deviceIdentification: string
  bearerTokenEncrypted: string
  status: ObserverConnectionStatus
  worlds: string[]
  raidWorlds: string[]
  lastOkAt: Date | null
  lastError: string | null
  lastRefreshedAt: Date | null
  rulesEnsuredForSsMs: number | null
  raidRulesEnsuredAt: Date | null
  createdAt: Date
  updatedAt: Date
}

function mapObserverConnectionRow(r: {
  id: string
  userId: string
  deviceIdentification: string
  bearerTokenEncrypted: string
  status: ObserverConnectionStatus
  worlds: string[] | null
  raidWorlds: string[] | null
  lastOkAt: Date | null
  lastError: string | null
  lastRefreshedAt: Date | null
  rulesEnsuredForSsMs: number | null
  raidRulesEnsuredAt: Date | null
  createdAt: Date
  updatedAt: Date
}): ObserverConnectionRow {
  return {
    id: r.id,
    userId: r.userId,
    deviceIdentification: r.deviceIdentification,
    bearerTokenEncrypted: r.bearerTokenEncrypted,
    status: r.status,
    worlds: r.worlds ?? [],
    raidWorlds: r.raidWorlds ?? [],
    lastOkAt: r.lastOkAt,
    lastError: r.lastError,
    lastRefreshedAt: r.lastRefreshedAt,
    rulesEnsuredForSsMs: r.rulesEnsuredForSsMs,
    raidRulesEnsuredAt: r.raidRulesEnsuredAt,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  }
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
  return rows.map(mapObserverConnectionRow)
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
  return mapObserverConnectionRow(row)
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
  return mapObserverConnectionRow(row)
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

/** Raid worlds claimed by active connections. lower → display. */
export function flattenAssignedRaidWorlds(
  connections: readonly { raidWorlds: string[] }[],
): Map<string, string> {
  const map = new Map<string, string>()
  for (const c of connections) {
    for (const w of c.raidWorlds) {
      const key = w.toLowerCase()
      if (!map.has(key)) map.set(key, w)
    }
  }
  return map
}

/**
 * @deprecated Prefer {@link planRaidAssignments}. Kept for callers that only need
 * single-connection exclusive world picks.
 */
export function assignRaidWorldsForConnection(args: {
  capable: readonly string[]
  coveredByOthers: Set<string>
  maxSlots: number
}): string[] {
  const out: string[] = []
  const used = new Set<string>()
  for (const w of args.capable) {
    if (out.length >= args.maxSlots) break
    const name = w.trim()
    if (!name) continue
    const low = name.toLowerCase()
    if (used.has(low) || args.coveredByOthers.has(low)) continue
    used.add(low)
    out.push(name)
  }
  return out
}

/** One world a connection can contribute raid tracking for. */
export type RaidWorldCandidate = {
  connectionId: string
  /** Display casing for the world. */
  worldName: string
  /** Catalog-intersected explored region ids (deduped). */
  exploredRegionIds: readonly number[]
  /** Prefer MWC-tracked worlds for this connection when scores tie. */
  preferred?: boolean
}

export type RaidWorldAssignment = {
  connectionId: string
  worldName: string
  regionIds: number[]
}

export type PlanRaidAssignmentsResult = {
  /** Assignments grouped by connection id (order stable by pick sequence). */
  byConnection: Map<string, RaidWorldAssignment[]>
  /** Union coverage per world key (lower). */
  worldCoverage: Map<
    string,
    { worldName: string; coveredRegionIds: number[]; complete: boolean }
  >
  assignments: RaidWorldAssignment[]
}

/**
 * Plan community raid rules across connections.
 *
 * - Prefer accounts with the **most** explored areas (for gap-fill: most new areas).
 * - Same world may be assigned to **multiple** connections when their explored sets
 *   cover complementary region ids (union aims to cover the full catalog).
 * - Each connection is limited to `maxRulesPerConnection` world rules.
 * - Each assignment’s `regionIds` are that account’s explored regions on that world
 *   (only areas they can actually unlock in Observer).
 */
export function planRaidAssignments(args: {
  catalogRegionIds: readonly number[]
  candidates: readonly RaidWorldCandidate[]
  maxRulesPerConnection: number
}): PlanRaidAssignmentsResult {
  const catalog = [
    ...new Set(
      args.catalogRegionIds.filter((id) => typeof id === 'number' && Number.isFinite(id)),
    ),
  ].sort((a, b) => a - b)
  const catalogSet = new Set(catalog)
  const maxSlots = Math.max(0, Math.floor(args.maxRulesPerConnection))

  type Norm = {
    connectionId: string
    worldName: string
    worldKey: string
    explored: number[]
    preferred: boolean
  }

  const norms: Norm[] = []
  for (const c of args.candidates) {
    if (!c.connectionId || !c.worldName.trim()) continue
    const explored = [
      ...new Set(
        c.exploredRegionIds.filter((id) => catalogSet.has(id)),
      ),
    ].sort((a, b) => a - b)
    if (explored.length === 0) continue
    norms.push({
      connectionId: c.connectionId,
      worldName: c.worldName.trim(),
      worldKey: c.worldName.trim().toLowerCase(),
      explored,
      preferred: Boolean(c.preferred),
    })
  }

  const remaining = new Map<string, Set<number>>()
  const displayName = new Map<string, string>()
  for (const n of norms) {
    if (!remaining.has(n.worldKey)) {
      remaining.set(n.worldKey, new Set(catalog))
      displayName.set(n.worldKey, n.worldName)
    }
  }

  const slotsLeft = new Map<string, number>()
  for (const n of norms) {
    if (!slotsLeft.has(n.connectionId)) slotsLeft.set(n.connectionId, maxSlots)
  }

  const pairTaken = new Set<string>()
  const assignments: RaidWorldAssignment[] = []

  const scoreOf = (n: Norm, gain: number): number => {
    // Prefer largest gain of still-uncovered areas, then richest explorer, then MWC.
    return (
      gain * 1_000_000 +
      n.explored.length * 1_000 +
      (n.preferred ? 10 : 0)
    )
  }

  while (true) {
    let best: Norm | null = null
    let bestScore = -1

    for (const n of norms) {
      const left = slotsLeft.get(n.connectionId) ?? 0
      if (left <= 0) continue
      const pairKey = `${n.connectionId}\0${n.worldKey}`
      if (pairTaken.has(pairKey)) continue
      const rem = remaining.get(n.worldKey)
      if (!rem || rem.size === 0) continue
      let gain = 0
      for (const id of n.explored) {
        if (rem.has(id)) gain += 1
      }
      if (gain === 0) continue
      const score = scoreOf(n, gain)
      if (
        best == null ||
        score > bestScore ||
        (score === bestScore &&
          (n.connectionId < best.connectionId ||
            (n.connectionId === best.connectionId && n.worldKey < best.worldKey)))
      ) {
        best = n
        bestScore = score
      }
    }

    if (!best) break

    const rem = remaining.get(best.worldKey)!
    for (const id of best.explored) rem.delete(id)

    pairTaken.add(`${best.connectionId}\0${best.worldKey}`)
    slotsLeft.set(best.connectionId, (slotsLeft.get(best.connectionId) ?? 1) - 1)
    assignments.push({
      connectionId: best.connectionId,
      worldName: best.worldName,
      regionIds: best.explored,
    })
  }

  const byConnection = new Map<string, RaidWorldAssignment[]>()
  for (const a of assignments) {
    const list = byConnection.get(a.connectionId) ?? []
    list.push(a)
    byConnection.set(a.connectionId, list)
  }

  const worldCoverage = new Map<
    string,
    { worldName: string; coveredRegionIds: number[]; complete: boolean }
  >()
  for (const [key, rem] of remaining) {
    const covered = catalog.filter((id) => !rem.has(id))
    worldCoverage.set(key, {
      worldName: displayName.get(key) ?? key,
      coveredRegionIds: covered,
      complete: rem.size === 0 && catalog.length > 0,
    })
  }
  // Worlds never remaining-tracked shouldn't appear; also mark fully covered ones
  // with zero remaining after all assignments.
  for (const a of assignments) {
    const key = a.worldName.toLowerCase()
    if (worldCoverage.has(key)) continue
    worldCoverage.set(key, {
      worldName: a.worldName,
      coveredRegionIds: [...a.regionIds],
      complete: catalog.length > 0 && a.regionIds.length >= catalog.length,
    })
  }

  return { byConnection, worldCoverage, assignments }
}

async function resolveSourceFromWorldList(
  db: Db,
  worldName: string,
  pickWorlds: (c: ObserverConnectionRow) => string[],
): Promise<ResolvedObserverWorldSource | null> {
  const key = worldName.trim().toLowerCase()
  if (!key) return null

  const active = await listActiveObserverConnections(db)
  for (const c of active) {
    const match = pickWorlds(c).find((w) => w.toLowerCase() === key)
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

/** Resolve bearer + connection id for an MWC world (first active community connection). */
export async function resolveObserverSourceForWorld(
  db: Db,
  worldName: string,
): Promise<ResolvedObserverWorldSource | null> {
  return resolveSourceFromWorldList(db, worldName, (c) => c.worlds)
}

/** Resolve bearer for a raid-tracked world (first active connection with raidWorlds). */
export async function resolveObserverSourceForRaidWorld(
  db: Db,
  worldName: string,
): Promise<ResolvedObserverWorldSource | null> {
  return resolveSourceFromWorldList(db, worldName, (c) => c.raidWorlds)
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

export type ResolveObserverWorldSelectionResult =
  | { ok: true; worlds: string[] }
  | {
      ok: false
      error: 'empty' | 'too_many' | 'unknown_world' | 'world_taken' | 'duplicate'
      detail?: string
    }

/**
 * Resolve user-picked world names against a catalog (case-insensitive).
 * Rejects empty/oversized lists, unknown names, and worlds claimed by others.
 */
export function resolveObserverWorldSelection(args: {
  requested: readonly string[]
  catalog: readonly string[]
  coveredByOthers: Set<string>
  maxSlots?: number
}): ResolveObserverWorldSelectionResult {
  const max = args.maxSlots ?? 5
  if (args.requested.length === 0) {
    return { ok: false, error: 'empty' }
  }
  if (args.requested.length > max) {
    return { ok: false, error: 'too_many', detail: String(max) }
  }

  const catalogByKey = new Map<string, string>()
  for (const w of args.catalog) {
    const name = w.trim()
    if (!name) continue
    const key = name.toLowerCase()
    if (!catalogByKey.has(key)) catalogByKey.set(key, name)
  }

  const out: string[] = []
  const used = new Set<string>()
  for (const raw of args.requested) {
    const trimmed = raw.trim()
    if (!trimmed) continue
    const key = trimmed.toLowerCase()
    if (used.has(key)) {
      return { ok: false, error: 'duplicate', detail: trimmed }
    }
    const resolved = catalogByKey.get(key)
    if (!resolved) {
      return { ok: false, error: 'unknown_world', detail: trimmed }
    }
    if (args.coveredByOthers.has(key)) {
      return { ok: false, error: 'world_taken', detail: resolved }
    }
    used.add(key)
    out.push(resolved)
  }

  if (out.length === 0) {
    return { ok: false, error: 'empty' }
  }
  return { ok: true, worlds: out }
}

/** Merge catalog sources into a unique, sorted list preserving first-seen casing. */
export function mergeWorldCatalogs(...lists: readonly (readonly string[])[]): string[] {
  const map = new Map<string, string>()
  for (const list of lists) {
    for (const w of list) {
      const name = w.trim()
      if (!name) continue
      const key = name.toLowerCase()
      if (!map.has(key)) map.set(key, name)
    }
  }
  return [...map.values()].sort((a, b) => a.localeCompare(b))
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
    raidWorlds?: string[]
    lastOkAt?: Date | null
    lastError?: string | null
    lastRefreshedAt?: Date | null
    rulesEnsuredForSsMs?: number | null
    raidRulesEnsuredAt?: Date | null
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
      raidWorlds: row.raidWorlds ?? [],
      lastOkAt: row.lastOkAt ?? now,
      lastError: row.lastError ?? null,
      lastRefreshedAt: row.lastRefreshedAt ?? now,
      rulesEnsuredForSsMs: row.rulesEnsuredForSsMs ?? null,
      raidRulesEnsuredAt: row.raidRulesEnsuredAt ?? null,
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
        ...(row.raidWorlds != null ? { raidWorlds: row.raidWorlds } : {}),
        lastOkAt: row.lastOkAt ?? now,
        lastError: row.lastError ?? null,
        lastRefreshedAt: row.lastRefreshedAt ?? now,
        rulesEnsuredForSsMs: row.rulesEnsuredForSsMs ?? null,
        ...(row.raidRulesEnsuredAt !== undefined
          ? { raidRulesEnsuredAt: row.raidRulesEnsuredAt }
          : {}),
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

/** Replace tracked worlds; clears `rulesEnsuredForSsMs` so the next planner re-pushes rules. */
export async function updateObserverConnectionWorlds(
  db: Db,
  id: string,
  worlds: string[],
  opts?: { bearerTokenEncrypted?: string; lastError?: string | null },
): Promise<void> {
  const now = new Date()
  await db
    .update(observerConnection)
    .set({
      worlds,
      rulesEnsuredForSsMs: null,
      lastOkAt: now,
      lastError: opts?.lastError ?? null,
      status: 'active',
      ...(opts?.bearerTokenEncrypted != null
        ? {
            bearerTokenEncrypted: opts.bearerTokenEncrypted,
            lastRefreshedAt: now,
          }
        : {}),
      updatedAt: now,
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
  opts?: {
    rulesEnsuredForSsMs?: number
    bearerTokenEncrypted?: string
    raidWorlds?: string[]
    raidRulesEnsuredAt?: Date | null
  },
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
      ...(opts?.raidWorlds != null ? { raidWorlds: opts.raidWorlds } : {}),
      ...(opts?.raidRulesEnsuredAt !== undefined
        ? { raidRulesEnsuredAt: opts.raidRulesEnsuredAt }
        : {}),
      updatedAt: new Date(),
    })
    .where(eq(observerConnection.id, id))
}

/** Replace raid worlds and (optionally) mark rules ensured. */
export async function updateObserverConnectionRaidWorlds(
  db: Db,
  id: string,
  raidWorlds: string[],
  opts?: {
    bearerTokenEncrypted?: string
    raidRulesEnsuredAt?: Date | null
  },
): Promise<void> {
  const now = new Date()
  await db
    .update(observerConnection)
    .set({
      raidWorlds,
      raidRulesEnsuredAt:
        opts?.raidRulesEnsuredAt !== undefined ? opts.raidRulesEnsuredAt : null,
      lastOkAt: now,
      lastError: null,
      status: 'active',
      ...(opts?.bearerTokenEncrypted != null
        ? {
            bearerTokenEncrypted: opts.bearerTokenEncrypted,
            lastRefreshedAt: now,
          }
        : {}),
      updatedAt: now,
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
      raidWorlds: [],
      raidRulesEnsuredAt: null,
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

export type ObserverWorldCoverage = {
  worldName: string
  mwcTracked: boolean
  raidTracked: boolean
  bootDetectedAt: Date | null
  mwcObservedAt: Date | null
  raidObservedAt: Date | null
}

export type ObserverCoverageSummary = {
  coveredWorlds: string[]
  coveredCount: number
  activeConnections: number
  bootDetectedToday: number
  raidCoveredWorlds: string[]
  boosts: {
    available: boolean
    observedAt: Date | null
    boostedCreatureName: string | null
    boostedBossName: string | null
  }
  worlds: ObserverWorldCoverage[]
}

export async function getObserverCoverageSummary(
  db: Db,
): Promise<ObserverCoverageSummary> {
  const active = await listActiveObserverConnections(db)
  const mwcCovered = flattenAssignedWorlds(active)
  const raidCovered = flattenAssignedRaidWorlds(active)
  const coveredWorlds = [...mwcCovered.values()].sort((a, b) => a.localeCompare(b))
  const raidCoveredWorlds = [...raidCovered.values()].sort((a, b) =>
    a.localeCompare(b),
  )

  const [mwcStates, raidStates, boosts] = await Promise.all([
    getAllMiniWorldChangeStates(db),
    getAllRaidStates(db),
    getDailyBoosts(db),
  ])

  const mwcByKey = new Map(
    mwcStates.map((s) => [s.worldName.toLowerCase(), s] as const),
  )
  const raidByKey = new Map(
    raidStates.map((s) => [s.worldName.toLowerCase(), s] as const),
  )

  const worldKeys = new Set<string>([...mwcCovered.keys(), ...raidCovered.keys()])
  for (const s of mwcStates) {
    if (s.worldName !== '*') worldKeys.add(s.worldName.toLowerCase())
  }
  for (const s of raidStates) {
    worldKeys.add(s.worldName.toLowerCase())
  }

  const worlds: ObserverWorldCoverage[] = [...worldKeys]
    .sort((a, b) => a.localeCompare(b))
    .map((key) => {
      const mwcName = mwcCovered.get(key)
      const raidName = raidCovered.get(key)
      const mwcState = mwcByKey.get(key)
      const raidState = raidByKey.get(key)
      const worldName = mwcName ?? raidName ?? mwcState?.worldName ?? raidState?.worldName ?? key
      return {
        worldName,
        mwcTracked: mwcCovered.has(key),
        raidTracked: raidCovered.has(key),
        bootDetectedAt: mwcState?.bootDetectedAt ?? null,
        mwcObservedAt: mwcState?.observedAt ?? null,
        raidObservedAt: raidState?.observedAt ?? null,
      }
    })

  const bootDetectedToday = mwcStates.filter((s) => s.bootDetectedAt != null).length
  const boostsAvailable =
    boosts != null &&
    (Boolean(boosts.boostedCreatureName?.trim()) ||
      Boolean(boosts.boostedBossName?.trim()))

  return {
    coveredWorlds,
    coveredCount: coveredWorlds.length,
    activeConnections: active.length,
    bootDetectedToday,
    raidCoveredWorlds,
    boosts: {
      available: boostsAvailable,
      observedAt: boosts?.observedAt ?? null,
      boostedCreatureName: boosts?.boostedCreatureName ?? null,
      boostedBossName: boosts?.boostedBossName ?? null,
    },
    worlds,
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
