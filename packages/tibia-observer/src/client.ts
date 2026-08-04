import {
  OBSERVER_API_VERSION,
  OBSERVER_CLIENT_VERSION,
  OBSERVER_ENDPOINTS,
} from './endpoints'
import type {
  Area,
  BoostedCreatureResponse,
  CharacterData,
  ExploredAreaData,
  LoginAccessTokenData,
  MiniWorldChange,
  MiniWorldChangeNotification,
  RaidAnnouncementNotification,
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

/**
 * Fallback when `/Status` dynamic settings are unavailable.
 * Override via dynamicClientSettings.maximumRaidNotificationRules when present.
 */
export const OBSERVER_MAX_RAID_RULES_DEFAULT = 10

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
  if (typeof v === 'number' && Number.isFinite(v)) return v
  if (typeof v === 'string' && v.trim()) {
    const n = Number(v)
    if (Number.isFinite(n)) return n
  }
  return null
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

/** Parse unique world names (no CipSoft MWC cap). */
export function parseObserverWorldList(
  value: string | readonly string[] | undefined | null,
  max = Number.POSITIVE_INFINITY,
): string[] {
  const parts =
    typeof value === 'string'
      ? value.split(',')
      : Array.isArray(value)
        ? value
        : []
  const seen = new Set<string>()
  const out: string[] = []
  for (const part of parts) {
    const w = (typeof part === 'string' ? part : '').trim()
    if (!w) continue
    const key = w.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(w)
    if (out.length >= max) break
  }
  return out
}

/** Max raid rules from Status dynamic settings, else {@link OBSERVER_MAX_RAID_RULES_DEFAULT}. */
export function maximumRaidNotificationRulesFromStatus(
  status: ObserverStatus | null | undefined,
): number {
  const dyn = status?.dynamicClientSettings
  if (isRecord(dyn)) {
    const n = asNumber(dyn.maximumRaidNotificationRules)
    if (n != null && n > 0) return Math.floor(n)
  }
  return OBSERVER_MAX_RAID_RULES_DEFAULT
}

function asArea(raw: unknown): Area | null {
  // Wire may be bare id lists: `[1, 2, 3]` or `["1"]`.
  if (typeof raw === 'number' || typeof raw === 'string') {
    const areaId = asNumber(raw)
    if (areaId == null) return null
    return { areaId, name: String(areaId) }
  }
  if (!isRecord(raw)) return null
  const areaId =
    asNumber(raw.areaId) ?? asNumber(raw.id) ?? asNumber(raw.regionId)
  if (areaId == null) return null
  // Name is optional for capability checks (ids are what matter for rules).
  const name =
    asString(raw.name) ?? asString(raw.areaName) ?? asString(raw.regionName) ?? String(areaId)
  return { areaId, name }
}

function unwrapAreasArray(raw: unknown): unknown[] {
  if (Array.isArray(raw)) return raw
  if (!isRecord(raw)) return []
  for (const key of ['areas', 'exploredAreas', 'regions', 'regionIds', 'items', 'data'] as const) {
    const v = raw[key]
    if (Array.isArray(v)) return v
  }
  return []
}

export function parseObserverAreaData(raw: unknown): Area[] {
  const out: Area[] = []
  for (const item of unwrapAreasArray(raw)) {
    const a = asArea(item)
    if (a) out.push(a)
  }
  return out
}

export function parseObserverExploredAreas(raw: unknown): ExploredAreaData[] {
  let arr: unknown = raw
  if (isRecord(raw) && !Array.isArray(raw)) {
    arr =
      raw.exploredAreas ??
      raw.worlds ??
      raw.data ??
      raw.items ??
      raw.results ??
      raw
  }
  if (!Array.isArray(arr)) return []

  const out: ExploredAreaData[] = []
  for (const item of arr) {
    if (!isRecord(item)) continue
    const world =
      asString(item.world) ?? asString(item.worldName) ?? asString(item.name)
    if (!world) continue
    const exploredRaw =
      item.exploredAreas ?? item.areas ?? item.regions ?? item.regionIds
    const exploredAreas: Area[] = []
    if (Array.isArray(exploredRaw)) {
      for (const a of exploredRaw) {
        const area = asArea(a)
        if (area) exploredAreas.push(area)
      }
    }
    out.push({ world, exploredAreas })
  }
  return out
}

/** True when every catalog area id is present in explored (full Measuring Tibia unlock). */
export function isWorldRaidCapable(
  exploredAreaIds: readonly number[],
  catalogAreaIds: readonly number[],
): boolean {
  if (catalogAreaIds.length === 0) return false
  const have = new Set(exploredAreaIds)
  for (const id of catalogAreaIds) {
    if (!have.has(id)) return false
  }
  return true
}

export type RaidUnlockCoverage = {
  world: string
  unlocked: number
  total: number
  complete: boolean
}

/**
 * Per-world unlock progress vs the area catalog (for logs / diagnostics).
 * Sorted by completeness then unlocked count (best first).
 */
export function listRaidUnlockCoverage(
  explored: readonly ExploredAreaData[],
  catalog: readonly Area[],
): RaidUnlockCoverage[] {
  const catalogIds = catalog.map((a) => a.areaId)
  const total = catalogIds.length
  if (total === 0) return []

  const catalogSet = new Set(catalogIds)
  const out: RaidUnlockCoverage[] = []
  const seen = new Set<string>()
  for (const e of explored) {
    const world = e.world?.trim()
    if (!world) continue
    const key = world.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    const have = new Set(e.exploredAreas.map((a) => a.areaId))
    let unlocked = 0
    for (const id of catalogSet) {
      if (have.has(id)) unlocked += 1
    }
    out.push({
      world,
      unlocked,
      total,
      complete: unlocked === total && total > 0,
    })
  }
  return out.sort((a, b) => {
    if (a.complete !== b.complete) return a.complete ? -1 : 1
    if (b.unlocked !== a.unlocked) return b.unlocked - a.unlocked
    return a.world.localeCompare(b.world)
  })
}

/**
 * Worlds where the Observer account has fully explored every catalog area
 * (raid-subscribable coverage).
 */
export function listRaidCapableWorlds(
  explored: readonly ExploredAreaData[],
  catalog: readonly Area[],
): string[] {
  return listRaidUnlockCoverage(explored, catalog)
    .filter((c) => c.complete)
    .map((c) => c.world)
}

export function parseRaidAnnouncements(raw: unknown): RaidAnnouncementNotification[] {
  const arr = Array.isArray(raw) ? raw : []
  const out: RaidAnnouncementNotification[] = []
  for (const item of arr) {
    if (!isRecord(item)) continue
    const raidIdRaw = item.raidId
    const raidId =
      typeof raidIdRaw === 'string' || typeof raidIdRaw === 'number'
        ? raidIdRaw
        : null
    const announcementDate = asString(item.announcementDate)
    const startDate = asString(item.startDate)
    const worldName = asString(item.worldName)
    const areaName = asString(item.areaName) ?? ''
    const subareaName = asString(item.subareaName) ?? ''
    if (raidId == null || !announcementDate || !startDate || !worldName) continue
    const ruleIds = Array.isArray(item.ruleIds)
      ? item.ruleIds.filter((x): x is string => typeof x === 'string')
      : []
    out.push({
      raidId,
      announcementDate,
      startDate,
      worldName,
      areaName,
      subareaName,
      ruleIds,
    })
  }
  return out
}

export function parseBoostedCreatureResponse(raw: unknown): BoostedCreatureResponse {
  if (!isRecord(raw)) {
    return { boostedCreature: null, boostedBoss: null }
  }
  const parseOne = (v: unknown) => {
    if (!isRecord(v)) return null
    const name = asString(v.name)
    const fileName = asString(v.fileName)
    if (!name) return null
    return { name, fileName: fileName ?? '' }
  }
  return {
    boostedCreature: parseOne(raw.boostedCreature),
    boostedBoss: parseOne(raw.boostedBoss),
  }
}

export async function fetchObserverAreaData(
  options: FetchObserverOptions,
): Promise<Area[]> {
  const ep = OBSERVER_ENDPOINTS.areaGetAreaData
  const res = await observerFetch(ep.path, {
    method: ep.method,
    bearerToken: options.bearerToken,
    timeoutMs: options.timeoutMs,
  })
  if (!res.ok) {
    throw await observerHttpError(res, 'Area/GetAreaData')
  }
  return parseObserverAreaData(await parseObserverJson(res, 'Area/GetAreaData'))
}

export async function fetchObserverExploredAreas(
  options: FetchObserverOptions,
): Promise<ExploredAreaData[]> {
  const ep = OBSERVER_ENDPOINTS.areaExploredAreas
  const res = await observerFetch(ep.path, {
    method: ep.method,
    bearerToken: options.bearerToken,
    timeoutMs: options.timeoutMs,
  })
  if (!res.ok) {
    throw await observerHttpError(res, 'Area/ExploredAreas')
  }
  return parseObserverExploredAreas(
    await parseObserverJson(res, 'Area/ExploredAreas'),
  )
}

export async function fetchObserverRaids(
  options: FetchObserverOptions,
): Promise<RaidAnnouncementNotification[]> {
  const ep = OBSERVER_ENDPOINTS.raids
  const res = await observerFetch(ep.path, {
    method: ep.method,
    bearerToken: options.bearerToken,
    timeoutMs: options.timeoutMs,
  })
  if (!res.ok) {
    throw await observerHttpError(res, 'Raids')
  }
  return parseRaidAnnouncements(await parseObserverJson(res, 'Raids'))
}

export async function fetchObserverBoostedCreature(
  options: FetchObserverOptions,
): Promise<BoostedCreatureResponse> {
  const ep = OBSERVER_ENDPOINTS.dashboardBoostedCreature
  const res = await observerFetch(ep.path, {
    method: ep.method,
    bearerToken: options.bearerToken,
    timeoutMs: options.timeoutMs,
  })
  if (!res.ok) {
    throw await observerHttpError(res, 'Dashboard/boostedCreature')
  }
  return parseBoostedCreatureResponse(
    await parseObserverJson(res, 'Dashboard/boostedCreature'),
  )
}

export type EnsureRaidNotificationRulesResult = {
  bearerToken: string
  worlds: string[]
  regionIds: number[]
  truncated: boolean
  rules: UserSettings['raidNotificationRules']
}

/**
 * Ensure raid notification rules for each world→regionIds mapping (max rules).
 * Refreshes the bearer via Account/login and stores settings (other rule groups preserved).
 */
export async function ensureRaidNotificationRules(options: {
  bearerToken: string
  /**
   * Per-world region subscriptions. Prefer this over a single global `regionIds`
   * so multi-account covers complementary areas.
   */
  worldRules?: readonly { world: string; regionIds: readonly number[] }[]
  /** @deprecated Use `worldRules`. Applied to every world when `worldRules` is empty. */
  worlds?: string[]
  /** @deprecated Use per-world `worldRules[].regionIds`. */
  regionIds?: number[]
  maxRules?: number
  timeoutMs?: number
}): Promise<EnsureRaidNotificationRulesResult> {
  const max = options.maxRules ?? OBSERVER_MAX_RAID_RULES_DEFAULT

  const rawRules =
    options.worldRules && options.worldRules.length > 0
      ? options.worldRules
      : (options.worlds ?? []).map((world) => ({
          world,
          regionIds: options.regionIds ?? [],
        }))

  const truncated = rawRules.filter((r) => r.world.trim()).length > max
  const selected = rawRules
    .filter((r) => r.world.trim())
    .slice(0, max)
    .map((r) => ({
      world: r.world.trim(),
      regionIds: [
        ...new Set(
          r.regionIds.filter((id) => typeof id === 'number' && Number.isFinite(id)),
        ),
      ].sort((a, b) => a - b),
    }))

  // Dedupe worlds (last wins) while preserving request order for first occurrence.
  const byWorld = new Map<string, { world: string; regionIds: number[] }>()
  for (const r of selected) {
    const key = r.world.toLowerCase()
    if (!byWorld.has(key)) byWorld.set(key, r)
  }
  const requested = [...byWorld.values()]

  const login = await refreshObserverSession({
    bearerToken: options.bearerToken,
    timeoutMs: options.timeoutMs,
  })
  const bearerToken = login.bearerToken!
  const settings = login.userSettings
  if (!settings) {
    throw new Error('[tibia-observer] login missing userSettings')
  }

  const existingByWorld = new Map(
    (settings.raidNotificationRules ?? [])
      .filter((r) => typeof r.world === 'string' && r.world.trim())
      .map((r) => [r.world!.toLowerCase(), r]),
  )

  const rules = requested.map(({ world, regionIds }) => {
    const prev = existingByWorld.get(world.toLowerCase())
    return {
      ruleId: prev?.ruleId ?? randomRuleId(),
      ruleName: prev?.ruleName?.trim() || `All raids ${world}`,
      world,
      regionIds,
      areaRevealed: 'appAndPushNotifications' as const,
      subareaRevealed: 'appAndPushNotifications' as const,
      raidStarted: 'appAndPushNotifications' as const,
    }
  })

  const next: UserSettings = {
    ...settings,
    appSetupCompleted: true,
    raidNotificationRules: rules,
  }

  const stored = await storeObserverUserSettings({
    bearerToken,
    settings: next,
    timeoutMs: options.timeoutMs,
  })

  const allRegionIds = [
    ...new Set(requested.flatMap((r) => r.regionIds)),
  ].sort((a, b) => a - b)

  return {
    bearerToken,
    worlds: requested.map((r) => r.world),
    regionIds: allRegionIds,
    truncated,
    rules: stored.raidNotificationRules ?? rules,
  }
}
