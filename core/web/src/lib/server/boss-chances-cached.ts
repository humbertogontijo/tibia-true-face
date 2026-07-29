import 'server-only'
import type { BossChances } from '@tibia-true-face/shared'
import { getServerApiOrigin } from './api-origin'

const TTL_MS = 20_000
const REQUEST_TIMEOUT_MS = 10_000

const cache = new Map<string, { t: number; v: unknown }>()
const inFlight = new Map<string, Promise<unknown>>()

async function withCache<T>(key: string, fetcher: () => Promise<T>): Promise<T> {
  const now = Date.now()
  const e = cache.get(key)
  if (e && now - e.t < TTL_MS) {
    return e.v as T
  }
  const inflight = inFlight.get(key) as Promise<T> | undefined
  if (inflight) {
    return inflight
  }
  const p = (async () => {
    const v = await fetcher()
    cache.set(key, { t: Date.now(), v })
    inFlight.delete(key)
    return v
  })()
  inFlight.set(key, p)
  try {
    return await p
  } catch (err) {
    inFlight.delete(key)
    throw err
  }
}

export type BossChancesWorldsResponse = { worlds: string[] }

export async function getBossChancesWorlds(): Promise<string[]> {
  const base = getServerApiOrigin()
  return withCache(`boss:worlds:${base}`, async () => {
    const res = await fetch(`${base}/api/boss-chances`, {
      next: { revalidate: 0 },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
    if (!res.ok) {
      throw new Error(`boss-chances: ${String(res.status)}`)
    }
    const body = (await res.json()) as BossChancesWorldsResponse
    return body.worlds
  })
}

export async function getBossChancesForWorld(
  world: string,
): Promise<BossChances | null> {
  const w = encodeURIComponent(world)
  const base = getServerApiOrigin()
  return withCache(`boss:world:${w}:${base}`, async () => {
    const res = await fetch(`${base}/api/boss-chances/${w}`, {
      next: { revalidate: 0 },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
    if (res.status === 404) {
      return null
    }
    if (!res.ok) {
      throw new Error(`boss-chances/${world}: ${String(res.status)}`)
    }
    return (await res.json()) as BossChances
  })
}
