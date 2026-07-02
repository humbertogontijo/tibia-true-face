import { TIBIADATA_V4_BASE } from './constants'

const DEFAULT_TIBIADATA_JSON_TIMEOUT_MS = 30_000
const TIBIADATA_USER_AGENT = 'tibia-true-face/1.0'

export type FetchTibiaDataJsonOptions = {
  timeoutMs?: number
}

export async function fetchTibiaDataJson<T>(
  path: string,
  options?: FetchTibiaDataJsonOptions,
): Promise<T> {
  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIBIADATA_JSON_TIMEOUT_MS
  const url = `${TIBIADATA_V4_BASE}${path.startsWith('/') ? path : `/${path}`}`
  const res = await fetch(url, {
    headers: {
      Accept: 'application/json',
      'User-Agent': TIBIADATA_USER_AGENT,
    },
    signal: AbortSignal.timeout(timeoutMs),
  })
  if (!res.ok) throw new Error(`${url} -> ${res.status}`)
  const rawText = await res.text()
  try {
    return JSON.parse(rawText) as T
  } catch {
    throw new Error(`${url} -> invalid JSON`)
  }
}

/**
 * Same as {@link fetchTibiaDataJson} but never throws: use for probes (capability checks, optional endpoints).
 */
export async function fetchTibiaDataJsonWithStatus<T>(
  path: string,
  options?: FetchTibiaDataJsonOptions,
): Promise<{
  status: number
  data: T | null
  url: string
  rawText: string
}> {
  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIBIADATA_JSON_TIMEOUT_MS
  const url = `${TIBIADATA_V4_BASE}${path.startsWith('/') ? path : `/${path}`}`
  const res = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(timeoutMs),
  })
  const rawText = await res.text()
  if (!res.ok) {
    return { status: res.status, data: null, url, rawText }
  }
  try {
    return {
      status: res.status,
      data: JSON.parse(rawText) as T,
      url,
      rawText,
    }
  } catch {
    return { status: res.status, data: null, url, rawText }
  }
}
