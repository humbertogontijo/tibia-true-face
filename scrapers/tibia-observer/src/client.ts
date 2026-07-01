export const OBSERVER_API_BASE = 'https://observer.tibia.com/api/v1.0'

export const OBSERVER_USER_AGENT = 'Dart/4.5 (dart:io)'

export type ObserverMiniWorldChangeEntry = {
  title: string
  world: string | null
  notificationId?: string | number | null
}

export type ObserverMiniWorldChangesByWorld = Map<string, string[]>

function isRecord(v: unknown): v is Record<string, unknown> {
  return v != null && typeof v === 'object' && !Array.isArray(v)
}

function worldFromRecord(obj: Record<string, unknown>): string | null {
  for (const key of ['world', 'gameWorld', 'worldName', 'World']) {
    const v = obj[key]
    if (typeof v === 'string' && v.trim()) return v.trim()
  }
  return null
}

function titleFromRecord(obj: Record<string, unknown>): string | null {
  for (const key of ['title', 'name', 'Title', 'miniWorldChangeTitle']) {
    const v = obj[key]
    if (typeof v === 'string' && v.trim()) return v.trim()
  }
  return null
}

function walkObserverJson(node: unknown, out: ObserverMiniWorldChangeEntry[]): void {
  if (Array.isArray(node)) {
    for (const item of node) walkObserverJson(item, out)
    return
  }
  if (!isRecord(node)) return

  const title = titleFromRecord(node)
  const world = worldFromRecord(node)
  const notificationId = node.notificationId ?? node.NotificationId ?? null

  if (title && (notificationId != null || world != null || node.active != null)) {
    out.push({ title, world, notificationId: notificationId as string | number | null })
  }

  for (const v of Object.values(node)) {
    if (v != null && typeof v === 'object') walkObserverJson(v, out)
  }
}

/** Parse Tibia Observer MiniWorldChanges JSON into flat entries. */
export function parseObserverMiniWorldChangesJson(raw: unknown): ObserverMiniWorldChangeEntry[] {
  const out: ObserverMiniWorldChangeEntry[] = []
  walkObserverJson(raw, out)

  const seen = new Set<string>()
  const deduped: ObserverMiniWorldChangeEntry[] = []
  for (const e of out) {
    const key = `${e.world ?? ''}\0${e.title}`
    if (seen.has(key)) continue
    seen.add(key)
    deduped.push(e)
  }
  return deduped
}

/** Group active MWC titles by world (entries without world go under `*` sentinel). */
export function groupMiniWorldChangesByWorld(
  entries: readonly ObserverMiniWorldChangeEntry[],
): ObserverMiniWorldChangesByWorld {
  const m = new Map<string, Set<string>>()
  for (const e of entries) {
    const world = e.world?.trim() || '*'
    const set = m.get(world) ?? new Set<string>()
    set.add(e.title)
    m.set(world, set)
  }
  const out: ObserverMiniWorldChangesByWorld = new Map()
  for (const [world, titles] of m) {
    out.set(world, [...titles].sort((a, b) => a.localeCompare(b)))
  }
  return out
}

export function activeMwcTitlesForWorld(
  byWorld: ObserverMiniWorldChangesByWorld,
  worldName: string,
): Set<string> {
  const direct = byWorld.get(worldName) ?? []
  const global = byWorld.get('*') ?? []
  return new Set([...direct, ...global].map((t) => t.toLowerCase()))
}

export type FetchObserverOptions = {
  bearerToken: string
  timeoutMs?: number
}

async function observerFetch(
  path: string,
  options: FetchObserverOptions & { method?: string; body?: string },
): Promise<Response> {
  const url = `${OBSERVER_API_BASE}${path}`
  return fetch(url, {
    method: options.method ?? 'GET',
    headers: {
      Authorization: `Bearer ${options.bearerToken}`,
      'accept-encoding': 'gzip',
      host: 'observer.tibia.com',
      'user-agent': OBSERVER_USER_AGENT,
      ...(options.body ? { 'content-type': 'application/json' } : {}),
    },
    body: options.body,
    signal: AbortSignal.timeout(options.timeoutMs ?? 30_000),
  })
}

export async function fetchObserverMiniWorldChanges(
  options: FetchObserverOptions,
): Promise<unknown> {
  const res = await observerFetch('/MiniWorldChanges', options)
  if (!res.ok) {
    throw new Error(`[tibia-observer] MiniWorldChanges ${res.status}`)
  }
  return res.json()
}

export async function refreshObserverBearerToken(
  options: FetchObserverOptions,
): Promise<string> {
  const res = await observerFetch('/Account/Login', {
    ...options,
    method: 'POST',
  })
  if (!res.ok) {
    throw new Error(`[tibia-observer] Account/Login ${res.status}`)
  }
  const data: unknown = await res.json()
  if (!isRecord(data)) throw new Error('[tibia-observer] login response not an object')
  const token = data.bearerToken ?? data.BearerToken
  if (typeof token !== 'string' || !token.trim()) {
    throw new Error('[tibia-observer] login response missing bearerToken')
  }
  return token.trim()
}

export function observerBearerTokenFromEnv(): string | null {
  const raw = process.env.OBSERVER_BEARER_TOKEN?.trim()
  return raw || null
}
