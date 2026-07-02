export const OBSERVER_API_BASE = 'https://observer.tibia.com/api/v1.0'

export const OBSERVER_USER_AGENT = 'Dart/4.5 (dart:io)'

/** Sentinel for global (all-world) MWC entries without a specific world. */
export const MWC_GLOBAL_WORLD_SENTINEL = '*'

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

function looksLikeMwcEntry(obj: Record<string, unknown>): boolean {
  const title = titleFromRecord(obj)
  if (!title) return false
  const hasWorld = worldFromRecord(obj) != null
  const notificationId = obj.notificationId ?? obj.NotificationId
  const active = obj.active ?? obj.Active
  if (notificationId != null) return true
  if (hasWorld && (active === true || active === 1 || active === 'true')) return true
  if (typeof obj.miniWorldChangeId === 'number' || typeof obj.MiniWorldChangeId === 'number') {
    return true
  }
  return false
}

function walkObserverJson(node: unknown, out: ObserverMiniWorldChangeEntry[]): void {
  if (Array.isArray(node)) {
    for (const item of node) walkObserverJson(item, out)
    return
  }
  if (!isRecord(node)) return

  if (looksLikeMwcEntry(node)) {
    out.push({
      title: titleFromRecord(node)!,
      world: worldFromRecord(node),
      notificationId: (node.notificationId ?? node.NotificationId ?? null) as string | number | null,
    })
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

/** Group active MWC titles by world (entries without world go under {@link MWC_GLOBAL_WORLD_SENTINEL}). */
export function groupMiniWorldChangesByWorld(
  entries: readonly ObserverMiniWorldChangeEntry[],
): ObserverMiniWorldChangesByWorld {
  const m = new Map<string, Set<string>>()
  for (const e of entries) {
    const world = e.world?.trim() || MWC_GLOBAL_WORLD_SENTINEL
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
  const global = byWorld.get(MWC_GLOBAL_WORLD_SENTINEL) ?? []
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
      'user-agent': OBSERVER_USER_AGENT,
      ...(options.body ? { 'content-type': 'application/json' } : {}),
    },
    body: options.body,
    signal: AbortSignal.timeout(options.timeoutMs ?? 30_000),
  })
}

async function parseObserverJson(res: Response, label: string): Promise<unknown> {
  let text: string
  try {
    text = await res.text()
  } catch (err) {
    throw new Error(`[tibia-observer] ${label} response read failed: ${String(err)}`)
  }
  try {
    return JSON.parse(text) as unknown
  } catch {
    throw new Error(`[tibia-observer] ${label} invalid JSON (${text.slice(0, 120)})`)
  }
}

export async function fetchObserverMiniWorldChanges(
  options: FetchObserverOptions,
): Promise<unknown> {
  const res = await observerFetch('/MiniWorldChanges', options)
  if (!res.ok) {
    throw new Error(`[tibia-observer] MiniWorldChanges ${res.status}`)
  }
  return parseObserverJson(res, 'MiniWorldChanges')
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
  const data: unknown = await parseObserverJson(res, 'Account/Login')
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
