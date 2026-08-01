import {
  OBSERVER_API_VERSION,
  OBSERVER_CLIENT_VERSION,
  OBSERVER_ENDPOINTS,
} from './endpoints'
import type {
  CharacterData,
  LoginAccessTokenData,
  MiniWorldChange,
  MiniWorldChangeNotification,
  UserSettings,
  WorldData,
} from './types'

export {
  OBSERVER_API_VERSION,
  OBSERVER_CLIENT_VERSION,
  OBSERVER_ENDPOINTS,
  OBSERVER_WEBSITE_CONNECT_URL,
  type ObserverEndpoint,
  type ObserverEndpointKey,
  type ObserverHttpMethod,
} from './endpoints'

export type * from './types'

export const OBSERVER_API_BASE =
  `https://observer.tibia.com/api/v${OBSERVER_API_VERSION}` as const

/** Matches Tibia Observer 1.1.5 (Dart 3.9). Set only outside the browser. */
export const OBSERVER_USER_AGENT = 'Dart/3.9 (dart:io)'

/** Sentinel for global (all-world) MWC entries without a specific world. */
export const MWC_GLOBAL_WORLD_SENTINEL = '*'

/** CipSoft `maximumMiniWorldChangeNotificationRules` (confirmed via `/Status`). */
export const OBSERVER_MAX_MWC_RULES = 5

export type ObserverMiniWorldChangesByWorld = Map<string, string[]>

export type ObserverLoginResultStatus =
  | 'success'
  | 'invalidAccessToken'
  | 'additionalAccessTokensRequired'
  | 'tokenExpired'
  | (string & {})

export type ObserverLoginResult = {
  status: ObserverLoginResultStatus
  bearerToken: string | null
  userdataForAdditionalAccessTokens: unknown
  statusForAdditionalAccessTokens: unknown
  userSettings: UserSettings | null
  accounts: unknown
  raw: unknown
}

export type ObserverStatus = {
  isAvailable: boolean
  minimalClientVersion: string | null
  dynamicClientSettings: unknown
  raw: unknown
}

export type LoginWithAccessTokenInput = {
  accessToken: string
  deviceIdentification: string
  clientVersion?: string
  additionalAccessTokens?: string[]
  timeoutMs?: number
}

export type FetchObserverOptions = {
  bearerToken: string
  timeoutMs?: number
}

function isBrowserRuntime(): boolean {
  return typeof globalThis !== 'undefined' && 'document' in globalThis
}

export function normalizeObserverAccessToken(value: string): string {
  const token = value.trim().toLowerCase()
  if (!/^[0-9a-z]{5}$/.test(token)) {
    throw new Error('[tibia-observer] accessToken must be 5 alphanumeric characters')
  }
  return token
}

/** Parse comma-separated world names (unique, max {@link OBSERVER_MAX_MWC_RULES}). */
export function parseObserverMwcWorlds(
  value: string | undefined | null,
  max = OBSERVER_MAX_MWC_RULES,
): string[] {
  if (value == null || !value.trim()) return []
  const seen = new Set<string>()
  const out: string[] = []
  for (const part of value.split(',')) {
    const w = part.trim()
    if (!w) continue
    const key = w.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(w)
    if (out.length >= max) break
  }
  return out
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return v != null && typeof v === 'object' && !Array.isArray(v)
}

function asString(v: unknown): string | null {
  return typeof v === 'string' && v.trim() ? v.trim() : null
}

function asNumber(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null
}

/** Parse `/MiniWorldChanges` wire items (`notificationId`, `world`, `title`, `body`, `ruleIds`). */
export function parseMiniWorldChangeNotifications(
  raw: unknown,
): MiniWorldChangeNotification[] {
  const arr = Array.isArray(raw) ? raw : []
  const out: MiniWorldChangeNotification[] = []
  for (const item of arr) {
    if (!isRecord(item)) continue
    const notificationId = asNumber(item.notificationId)
    const world = asString(item.world)
    const title = asString(item.title)
    const body = asString(item.body) ?? ''
    if (notificationId == null || !world || !title) continue
    const ruleIds = Array.isArray(item.ruleIds)
      ? item.ruleIds.filter((x): x is string => typeof x === 'string')
      : []
    out.push({ notificationId, world, title, body, ruleIds })
  }
  return out
}

export function groupMiniWorldChangesByWorld(
  notifications: readonly MiniWorldChangeNotification[],
): ObserverMiniWorldChangesByWorld {
  const m = new Map<string, Set<string>>()
  for (const n of notifications) {
    const world = n.world.trim() || MWC_GLOBAL_WORLD_SENTINEL
    const set = m.get(world) ?? new Set<string>()
    set.add(n.title)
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
  const key = worldName.toLowerCase()
  const direct =
    [...byWorld.entries()].find(([w]) => w.toLowerCase() === key)?.[1] ?? []
  const global = byWorld.get(MWC_GLOBAL_WORLD_SENTINEL) ?? []
  return new Set([...direct, ...global].map((t) => t.toLowerCase()))
}

export function maxNotificationIdForWorld(
  notifications: readonly MiniWorldChangeNotification[],
  worldName: string,
): number {
  const key = worldName.toLowerCase()
  let max = 0
  for (const n of notifications) {
    if (n.world.toLowerCase() === key && n.notificationId > max) max = n.notificationId
  }
  return max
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

async function observerFetch(
  path: string,
  options: {
    method?: string
    body?: string
    bearerToken?: string
    timeoutMs?: number
  },
): Promise<Response> {
  const url = `${OBSERVER_API_BASE}${path}`
  const headers: Record<string, string> = {}
  if (options.bearerToken) {
    headers.Authorization = `Bearer ${options.bearerToken}`
  }
  if (options.body) {
    headers['content-type'] = 'application/json'
  }
  // Forbidden / ignored in browsers; keep for Node/Bun to match the official app.
  if (!isBrowserRuntime()) {
    headers['user-agent'] = OBSERVER_USER_AGENT
  }

  const init: RequestInit & { proxy?: string } = {
    method: options.method ?? 'GET',
    headers,
    body: options.body,
    signal: AbortSignal.timeout(options.timeoutMs ?? 30_000),
  }

  // Same Tailscale / HTTP proxy as bazaar — observer.tibia.com is Cloudflare-fronted
  // and rejects bare datacenter IPs with 403 challenge pages.
  if (!isBrowserRuntime()) {
    const proxy = process.env.TIBIA_FETCH_PROXY?.trim()
    if (proxy) {
      init.proxy = /^[a-z][a-z0-9+.-]*:\/\//i.test(proxy) ? proxy : `http://${proxy}`
    }
  }

  return fetch(url, init)
}

async function observerHttpError(
  res: Response,
  label: string,
): Promise<Error> {
  let body = ''
  try {
    body = (await res.text()).replace(/\s+/g, ' ').trim().slice(0, 160)
  } catch {
    body = ''
  }
  const proxy = !isBrowserRuntime() && process.env.TIBIA_FETCH_PROXY?.trim() ? 'on' : 'off'
  const cf =
    /just a moment|cloudflare|cf-ray/i.test(body) ? ' cloudflare_challenge=1' : ''
  const bodyPart = body ? ` body=${JSON.stringify(body)}` : ''
  return new Error(
    `[tibia-observer] ${label} ${res.status} tibia_fetch_proxy=${proxy}${cf}${bodyPart}`,
  )
}

export function parseObserverLoginResult(raw: unknown): ObserverLoginResult {
  if (!isRecord(raw)) {
    throw new Error('[tibia-observer] login response not an object')
  }
  const statusRaw = raw.status
  const status =
    typeof statusRaw === 'string' && statusRaw.trim()
      ? (statusRaw.trim() as ObserverLoginResultStatus)
      : 'unknown'
  const token = raw.bearerToken
  const settings = raw.userSettings
  return {
    status,
    bearerToken: typeof token === 'string' && token.trim() ? token.trim() : null,
    userdataForAdditionalAccessTokens: raw.userdataForAdditionalAccessTokens ?? null,
    statusForAdditionalAccessTokens: raw.statusForAdditionalAccessTokens ?? [],
    userSettings: (settings as UserSettings | null) ?? null,
    accounts: raw.accounts ?? null,
    raw,
  }
}

export function parseObserverStatus(raw: unknown): ObserverStatus {
  if (!isRecord(raw)) {
    throw new Error('[tibia-observer] Status response not an object')
  }
  const minimal = raw.minimalClientVersion
  return {
    isAvailable: raw.isAvailable === true,
    minimalClientVersion: typeof minimal === 'string' && minimal.trim() ? minimal.trim() : null,
    dynamicClientSettings: raw.dynamicClientSettings ?? null,
    raw,
  }
}

export async function fetchObserverStatus(options?: {
  timeoutMs?: number
}): Promise<ObserverStatus> {
  const ep = OBSERVER_ENDPOINTS.status
  const res = await observerFetch(ep.path, {
    method: ep.method,
    timeoutMs: options?.timeoutMs,
  })
  if (!res.ok) {
    throw await observerHttpError(res, 'Status')
  }
  return parseObserverStatus(await parseObserverJson(res, 'Status'))
}

export async function loginWithAccessToken(
  input: LoginWithAccessTokenInput,
): Promise<ObserverLoginResult> {
  const accessToken = normalizeObserverAccessToken(input.accessToken)
  const deviceIdentification = input.deviceIdentification.trim()
  if (!deviceIdentification) {
    throw new Error('[tibia-observer] deviceIdentification is required')
  }

  const ep = OBSERVER_ENDPOINTS.accountLoginWithAccessToken
  const body: LoginAccessTokenData = {
    clientVersion: (input.clientVersion ?? OBSERVER_CLIENT_VERSION).trim() || OBSERVER_CLIENT_VERSION,
    accessToken,
    deviceIdentification,
    additionalAccessTokens: input.additionalAccessTokens ?? [],
  }
  const res = await observerFetch(ep.path, {
    method: ep.method,
    body: JSON.stringify(body),
    timeoutMs: input.timeoutMs,
  })
  if (!res.ok) {
    throw await observerHttpError(res, 'LoginWithAccessToken')
  }
  return parseObserverLoginResult(await parseObserverJson(res, 'LoginWithAccessToken'))
}

/** Refresh session; returns full login (settings + new bearer). */
export async function refreshObserverSession(
  options: FetchObserverOptions,
): Promise<ObserverLoginResult> {
  const ep = OBSERVER_ENDPOINTS.accountLogin
  const res = await observerFetch(ep.path, {
    method: ep.method,
    bearerToken: options.bearerToken,
    timeoutMs: options.timeoutMs,
  })
  if (!res.ok) {
    throw await observerHttpError(res, 'Account/Login')
  }
  const data = parseObserverLoginResult(await parseObserverJson(res, 'Account/Login'))
  if (!data.bearerToken) {
    throw new Error('[tibia-observer] login response missing bearerToken')
  }
  return data
}

/** Refresh session and return the new bearer string. */
export async function refreshObserverBearerToken(
  options: FetchObserverOptions,
): Promise<string> {
  return (await refreshObserverSession(options)).bearerToken!
}

export async function fetchObserverMiniWorldChanges(
  options: FetchObserverOptions,
): Promise<MiniWorldChangeNotification[]> {
  const ep = OBSERVER_ENDPOINTS.miniWorldChanges
  const res = await observerFetch(ep.path, {
    method: ep.method,
    bearerToken: options.bearerToken,
    timeoutMs: options.timeoutMs,
  })
  if (!res.ok) {
    throw await observerHttpError(res, 'MiniWorldChanges')
  }
  return parseMiniWorldChangeNotifications(await parseObserverJson(res, 'MiniWorldChanges'))
}

export async function fetchObserverMiniWorldChangeCatalog(
  options: FetchObserverOptions,
): Promise<MiniWorldChange[]> {
  const ep = OBSERVER_ENDPOINTS.miniWorldChangesGet
  const res = await observerFetch(ep.path, {
    method: ep.method,
    bearerToken: options.bearerToken,
    timeoutMs: options.timeoutMs,
  })
  if (!res.ok) {
    throw await observerHttpError(res, 'GetMiniWorldChanges')
  }
  const raw = await parseObserverJson(res, 'GetMiniWorldChanges')
  if (!Array.isArray(raw)) return []
  const out: MiniWorldChange[] = []
  for (const item of raw) {
    if (!isRecord(item)) continue
    const id = asNumber(item.id)
    const name = asString(item.name)
    if (id == null || !name) continue
    out.push({ id, name })
  }
  return out
}

export async function fetchObserverWorlds(
  options: FetchObserverOptions,
): Promise<WorldData[]> {
  const ep = OBSERVER_ENDPOINTS.worlds
  const res = await observerFetch(ep.path, {
    method: ep.method,
    bearerToken: options.bearerToken,
    timeoutMs: options.timeoutMs,
  })
  if (!res.ok) {
    throw await observerHttpError(res, 'Worlds')
  }
  const raw = await parseObserverJson(res, 'Worlds')
  return Array.isArray(raw) ? (raw as WorldData[]) : []
}

export async function fetchObserverCharacters(
  options: FetchObserverOptions,
): Promise<CharacterData[]> {
  const ep = OBSERVER_ENDPOINTS.accountCharacters
  const res = await observerFetch(ep.path, {
    method: ep.method,
    bearerToken: options.bearerToken,
    timeoutMs: options.timeoutMs,
  })
  if (!res.ok) {
    throw await observerHttpError(res, 'Account/characters')
  }
  const raw = await parseObserverJson(res, 'Account/characters')
  return Array.isArray(raw) ? (raw as CharacterData[]) : []
}

export async function storeObserverUserSettings(
  options: FetchObserverOptions & { settings: UserSettings },
): Promise<UserSettings> {
  const ep = OBSERVER_ENDPOINTS.settingsStoreUserSettings
  const res = await observerFetch(ep.path, {
    method: ep.method,
    bearerToken: options.bearerToken,
    body: JSON.stringify(options.settings),
    timeoutMs: options.timeoutMs,
  })
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    throw new Error(
      `[tibia-observer] StoreUserSettings ${res.status}${text ? `: ${text.slice(0, 300)}` : ''}`,
    )
  }
  return (await parseObserverJson(res, 'StoreUserSettings')) as UserSettings
}

function randomRuleId(): string {
  return crypto.randomUUID()
}

export type EnsureMiniWorldChangeRulesResult = {
  bearerToken: string
  worlds: string[]
  catalogIds: number[]
  truncated: boolean
  rules: UserSettings['miniWorldChangeNotificationRules']
}

/**
 * Ensure enabled MWC rules for `worlds` (max 5) covering **all** catalog MWC ids.
 * Refreshes the bearer via Account/login and stores settings.
 */
export async function ensureMiniWorldChangeRules(options: {
  bearerToken: string
  worlds: string[]
  timeoutMs?: number
}): Promise<EnsureMiniWorldChangeRulesResult> {
  const truncated = options.worlds.filter((w) => w.trim()).length > OBSERVER_MAX_MWC_RULES
  const requested = parseObserverMwcWorlds(options.worlds.join(','), OBSERVER_MAX_MWC_RULES)
  if (requested.length === 0) {
    throw new Error('[tibia-observer] at least one world is required')
  }

  const login = await refreshObserverSession({
    bearerToken: options.bearerToken,
    timeoutMs: options.timeoutMs,
  })
  const bearerToken = login.bearerToken!
  const settings = login.userSettings
  if (!settings) {
    throw new Error('[tibia-observer] login missing userSettings')
  }

  const catalog = await fetchObserverMiniWorldChangeCatalog({
    bearerToken,
    timeoutMs: options.timeoutMs,
  })
  const catalogIds = catalog.map((c) => c.id).sort((a, b) => a - b)
  if (catalogIds.length === 0) {
    throw new Error('[tibia-observer] empty MWC catalog')
  }

  const existingByWorld = new Map(
    (settings.miniWorldChangeNotificationRules ?? []).map((r) => [r.world.toLowerCase(), r]),
  )

  const rules = requested.map((world) => {
    const prev = existingByWorld.get(world.toLowerCase())
    return {
      ruleId: prev?.ruleId ?? randomRuleId(),
      ruleName: prev?.ruleName?.trim() || `All MWCs ${world}`,
      isEnabled: true,
      world,
      miniworldChanges: catalogIds,
      notifications: 'appAndPushNotifications' as const,
    }
  })

  const next: UserSettings = {
    ...settings,
    appSetupCompleted: true,
    miniWorldChangeNotificationRules: rules,
  }

  const stored = await storeObserverUserSettings({
    bearerToken,
    settings: next,
    timeoutMs: options.timeoutMs,
  })

  return {
    bearerToken,
    worlds: requested,
    catalogIds,
    truncated,
    rules: stored.miniWorldChangeNotificationRules ?? rules,
  }
}

export function maskObserverToken(token: string): string {
  const t = token.trim()
  if (t.length <= 4) return '••••'
  return `••••${t.slice(-4)}`
}
