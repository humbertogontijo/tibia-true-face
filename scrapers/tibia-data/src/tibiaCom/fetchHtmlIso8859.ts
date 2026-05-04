import UserAgent from 'user-agents'

const REQUEST_TIMEOUT_MS = 25_000

export const TIBIA_SITE_ROOT = 'https://www.tibia.com/'

const HTML_ACCEPT =
  'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'

export type FetchHtmlIso8859Options = {
  referer?: string
  /** @default 25s — see `REQUEST_TIMEOUT_MS` in this module */
  timeoutMs?: number
}

function tibiaGetHeaders(userAgent: string, referer: string): HeadersInit {
  return {
    Accept: HTML_ACCEPT,
    'Accept-Language': 'en-US,en;q=0.9',
    Referer: referer,
    'User-Agent': userAgent,
  }
}

export async function fetchHtmlIso8859(
  url: string,
  options?: FetchHtmlIso8859Options,
): Promise<string> {
  const ua = new UserAgent().toString()
  const referer = options?.referer ?? TIBIA_SITE_ROOT
  const response = await fetch(url, {
    signal: AbortSignal.timeout(options?.timeoutMs ?? REQUEST_TIMEOUT_MS),
    headers: tibiaGetHeaders(ua, referer),
  })
  if (!response.ok) {
    throw new Error(`fetchHtmlIso8859: bad status ${response.status} ${url}`)
  }
  const buf = await response.arrayBuffer()
  return new TextDecoder('iso-8859-1').decode(buf)
}
