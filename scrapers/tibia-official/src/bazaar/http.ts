import UserAgent from 'user-agents'
import { socksDispatcher } from 'fetch-socks'

const REQUEST_TIMEOUT_MS = 25_000

/** Root site; used as Referer for list/worlds fetches (browser-like request chain). */
export const TIBIA_SITE_ROOT = 'https://www.tibia.com/'

/** Which character-trade section the list/detail URLs target (same strings for list + details). */
export type CharacterTradeSubtopic =
  | 'currentcharactertrades'
  | 'pastcharactertrades'

export const CHARACTER_TRADE_SUBTOPIC_CURRENT =
  'currentcharactertrades' as const satisfies CharacterTradeSubtopic
export const CHARACTER_TRADE_SUBTOPIC_PAST =
  'pastcharactertrades' as const satisfies CharacterTradeSubtopic

export function auctionListFirstPageUrl(
  subtopic: CharacterTradeSubtopic,
): string {
  return `https://www.tibia.com/charactertrade/?subtopic=${subtopic}`
}

/** First list page (used to read total page count from pagination). */
export const AUCTION_LIST_FIRST_PAGE = auctionListFirstPageUrl(
  CHARACTER_TRADE_SUBTOPIC_CURRENT,
)

export const AUCTION_LIST_FIRST_PAGE_PAST = auctionListFirstPageUrl(
  CHARACTER_TRADE_SUBTOPIC_PAST,
)

/** List pages after page 1 (page index ≥ 2). Page 1 is {@link auctionListFirstPageUrl}. */
export function auctionListPageUrl(
  pageIndex: number,
  subtopic: CharacterTradeSubtopic = CHARACTER_TRADE_SUBTOPIC_CURRENT,
): string {
  return `https://www.tibia.com/charactertrade/?subtopic=${subtopic}&currentpage=${pageIndex}`
}

/** Tibia game worlds overview (online counts); used by bazaar poll guards. */
export const WORLDS_LIST_URL =
  'https://www.tibia.com/community/?subtopic=worlds'

const POST_ENDPOINT =
  'https://www.tibia.com/websiteservices/handle_charactertrades.php'

/** Chrome-like document Accept; broader type list helps pass Cloudflare bot checks. */
const HTML_ACCEPT =
  'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8'

function tibiaNavigationHeaders(userAgent: string, referer: string): HeadersInit {
  return {
    Accept: HTML_ACCEPT,
    'Accept-Language': 'en-US,en;q=0.9',
    Referer: referer,
    'User-Agent': userAgent,
    'Upgrade-Insecure-Requests': '1',
    'Sec-Fetch-Dest': 'document',
    'Sec-Fetch-Mode': 'navigate',
    'Sec-Fetch-Site': 'same-origin',
    'Sec-Fetch-User': '?1',
  }
}

function tibiaXhrPostHeaders(userAgent: string, referer: string): HeadersInit {
  return {
    Accept: 'application/json, text/javascript, */*; q=0.01',
    'Accept-Language': 'en-US,en;q=0.9',
    Referer: referer,
    'User-Agent': userAgent,
    'X-Requested-With': 'XMLHttpRequest',
    'Sec-Fetch-Dest': 'empty',
    'Sec-Fetch-Mode': 'cors',
    'Sec-Fetch-Site': 'same-origin',
  }
}

export type FetchHtmlIso8859Options = {
  /** If omitted, defaults by URL: detail pages use {@link AUCTION_LIST_FIRST_PAGE}, else {@link TIBIA_SITE_ROOT}. */
  referer?: string
  /** @default {@link REQUEST_TIMEOUT_MS} */
  timeoutMs?: number
}

function defaultRefererForTibiaUrl(url: string): string {
  if (url.includes('page=details')) {
    if (url.includes('subtopic=pastcharactertrades')) {
      return AUCTION_LIST_FIRST_PAGE_PAST
    }
    return AUCTION_LIST_FIRST_PAGE
  }
  return TIBIA_SITE_ROOT
}

type TibiaSocksProxyConfig = {
  type: 5
  host: string
  port: number
  userId?: string
  password?: string
}

/**
 * SOCKS5 / SOCKS5h only (`socks5h://` accepted; hostname resolution follows undici/fetch-socks).
 * Uses `fetch-socks` because Bun's `fetch` often ignores `socks-proxy-agent` dispatchers.
 */
export function parseTibiaSocksProxyConfig(): TibiaSocksProxyConfig | undefined {
  const raw = process.env.TIBIA_FETCH_PROXY?.trim()
  if (!raw) return undefined

  let url = raw
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(url)) {
    url = `socks5://${url}`
  }

  const lower = url.toLowerCase()
  if (!lower.startsWith('socks5://') && !lower.startsWith('socks5h://')) {
    throw new Error(
      `TIBIA_FETCH_PROXY must be socks5:// or socks5h:// (HTTP CONNECT removed). Got: ${raw.slice(0, 96)}`,
    )
  }

  const parsed = new URL(url)
  const port = parsed.port ? Number(parsed.port) : 1080
  if (!Number.isFinite(port) || port <= 0) {
    throw new Error(`TIBIA_FETCH_PROXY has invalid port: ${parsed.port}`)
  }

  const proxy: TibiaSocksProxyConfig = {
    type: 5,
    host: parsed.hostname,
    port,
  }
  if (parsed.username) {
    proxy.userId = decodeURIComponent(parsed.username)
  }
  if (parsed.password) {
    proxy.password = decodeURIComponent(parsed.password)
  }
  return proxy
}

type TibiaFetchInit = RequestInit & {
  dispatcher?: ReturnType<typeof socksDispatcher>
}

let cachedSocksDispatcher: ReturnType<typeof socksDispatcher> | undefined
let cachedSocksProxyKey: string | undefined

function socksProxyCacheKey(proxy: TibiaSocksProxyConfig): string {
  return `${proxy.host}:${String(proxy.port)}:${proxy.userId ?? ''}`
}

/** One socks dispatcher per process (Bun's undici Agent has no reliable `close()`). */
function getTibiaSocksDispatcher(): ReturnType<typeof socksDispatcher> | undefined {
  const proxy = parseTibiaSocksProxyConfig()
  if (!proxy) return undefined
  const key = socksProxyCacheKey(proxy)
  if (cachedSocksDispatcher && cachedSocksProxyKey === key) {
    return cachedSocksDispatcher
  }
  cachedSocksDispatcher = socksDispatcher(proxy)
  cachedSocksProxyKey = key
  return cachedSocksDispatcher
}

function beginTibiaFetch(base: RequestInit): {
  init: TibiaFetchInit
  end: () => void
} {
  const dispatcher = getTibiaSocksDispatcher()
  if (!dispatcher) {
    return { init: base, end: () => undefined }
  }
  return {
    init: { ...base, dispatcher },
    end: () => undefined,
  }
}

/** True when `TIBIA_FETCH_PROXY` is non-empty (no scheme validation — avoids throwing while logging). */
function isTibiaFetchProxyEnvSet(): boolean {
  const raw = process.env.TIBIA_FETCH_PROXY?.trim()
  return typeof raw === 'string' && raw.length > 0
}

const CF_JS_CHALLENGE_BODY_PREFIX_LEN = 12_288

/** When Cloudflare fronts Tibia.com, scripted clients typically get HTTP 403 with `cf-mitigated: challenge` and a JS interstitial (“Just a moment…”). */
function isCfMitigatedChallengeHeader(headers: Headers): boolean {
  return (headers.get('cf-mitigated') ?? '').toLowerCase().trim() === 'challenge'
}

/**
 * Parses a single response payload (already read as UTF-8 / Latin-1 text) — used when status is already non-OK.
 *
 * Exported for targeted tests without network.
 */
export function responseBodyIndicatesCloudflareJsChallenge(html: string): boolean {
  const h = html.length > CF_JS_CHALLENGE_BODY_PREFIX_LEN
    ? html.slice(0, CF_JS_CHALLENGE_BODY_PREFIX_LEN)
    : html
  return (
    h.includes('Just a moment') ||
    h.includes('window._cf_chl_opt') ||
    h.includes('/cdn-cgi/challenge-platform/') ||
    h.includes('challenges.cloudflare.com')
  )
}

async function consumeBodyForErrorClassification(response: Response): Promise<string> {
  try {
    return await response.text()
  } catch {
    return ''
  }
}

function bazaarBlockedError(opts: {
  phase: string
  status: number
  hint: string
  cloudflareChallenge: boolean
}): Error {
  const marker = opts.cloudflareChallenge ? 'cloudflare_challenge' : ''
  return new Error(
    `${opts.phase}: bad status ${opts.status}${marker ? ` ${marker}` : ''} ${opts.hint}`,
  )
}

async function rejectNonOkTibiaHtmlResponse(
  response: Response,
  phase: string,
  urlHint: string,
): Promise<never> {
  const raw = await consumeBodyForErrorClassification(response)
  const cloudflareChallenge =
    isCfMitigatedChallengeHeader(response.headers) ||
    responseBodyIndicatesCloudflareJsChallenge(raw)
  throw bazaarBlockedError({
    phase,
    status: response.status,
    hint: urlHint,
    cloudflareChallenge,
  })
}

/**
 * Log when Tibia character-trade HTTP fails with 403 or 429 (messages from {@link fetchHtmlIso8859} / {@link postAuctionHtml}).
 * Includes whether {@link TIBIA_FETCH_PROXY} is configured — does not log the proxy URL.
 */
export function logTibiaOfficialBazaarHttpBlocked(err: unknown): void {
  if (!(err instanceof Error)) return
  const m = err.message
  if (!/\bbad status (403|429)\b/.test(m)) return
  const code = /\b403\b/.test(m) ? '403' : '429'
  const proxy = isTibiaFetchProxyEnvSet() ? 'on' : 'off'
  const cf = m.includes('cloudflare_challenge')
  const tail = cf
    ? ` — Cloudflare JS challenge (${code}); elephantmq backoff + cooldown`
    : ' — elephantmq worker will rate-limit backoff'
  console.warn(`[bazaar] Tibia returned HTTP ${code} (tibia_fetch_proxy=${proxy})${tail}`)
}

export async function fetchHtmlIso8859(
  url: string,
  options?: FetchHtmlIso8859Options,
): Promise<string> {
  const ua = new UserAgent().toString()
  const referer = options?.referer ?? defaultRefererForTibiaUrl(url)
  const { init, end } = beginTibiaFetch({
    signal: AbortSignal.timeout(options?.timeoutMs ?? REQUEST_TIMEOUT_MS),
    headers: tibiaNavigationHeaders(ua, referer),
  })
  try {
    const response = await fetch(url, init)
    if (!response.ok) {
      await rejectNonOkTibiaHtmlResponse(response, 'fetchHtmlIso8859', url)
    }
    const buf = await response.arrayBuffer()
    return new TextDecoder('iso-8859-1').decode(buf)
  } finally {
    end()
  }
}

export const requestTypeKeys = {
  items: 0,
  storeItems: 1,
  mounts: 2,
  storeMounts: 3,
  outfits: 4,
  storeOutfits: 5,
} as const

export type RequestType = keyof typeof requestTypeKeys

export type GetAuctionHtmlOptions = {
  characterTradeSubtopic?: CharacterTradeSubtopic
}

export async function getAuctionHtml(
  auctionId: number,
  options?: GetAuctionHtmlOptions,
): Promise<string> {
  const subtopic =
    options?.characterTradeSubtopic ?? CHARACTER_TRADE_SUBTOPIC_CURRENT
  const listFirst =
    subtopic === CHARACTER_TRADE_SUBTOPIC_PAST
      ? AUCTION_LIST_FIRST_PAGE_PAST
      : AUCTION_LIST_FIRST_PAGE
  const url = `https://www.tibia.com/charactertrade/?subtopic=${subtopic}&page=details&auctionid=${auctionId}`
  return fetchHtmlIso8859(url, { referer: listFirst })
}

export async function postAuctionHtml(args: {
  auctionId: number
  pageIndex: number
  type: RequestType
  characterTradeSubtopic?: CharacterTradeSubtopic
}): Promise<string> {
  const subtopic = args.characterTradeSubtopic ?? CHARACTER_TRADE_SUBTOPIC_CURRENT
  const body = new FormData()
  body.append('auctionid', String(args.auctionId))
  body.append('currentpage', String(args.pageIndex))
  body.append('type', String(requestTypeKeys[args.type]))

  const detailUrl = `https://www.tibia.com/charactertrade/?subtopic=${subtopic}&page=details&auctionid=${args.auctionId}`
  const { init, end } = beginTibiaFetch({
    method: 'POST',
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    headers: tibiaXhrPostHeaders(new UserAgent().toString(), detailUrl),
    body,
  })
  try {
    const response = await fetch(POST_ENDPOINT, init)
    if (!response.ok) {
      await rejectNonOkTibiaHtmlResponse(
        response,
        'postAuctionHtml',
        `auctionid=${String(args.auctionId)} POST ${POST_ENDPOINT}`,
      )
    }
    const data = (await response.json()) as {
      AjaxObjects: { Data: string }[]
    }
    const [ajax] = data.AjaxObjects
    return ajax.Data
  } finally {
    end()
  }
}
