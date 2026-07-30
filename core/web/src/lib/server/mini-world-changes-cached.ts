import 'server-only'
import { getServerApiOrigin } from './api-origin'

const TTL_MS = 20_000
const REQUEST_TIMEOUT_MS = 10_000

export type MiniWorldChangeWorldDto = {
  worldName: string
  activeTitles: string[]
  notifications: {
    notificationId: number
    title: string
    body: string
    ruleIds: string[]
  }[]
  maxNotificationId: number
  bootDetectedAt: string | null
  observedAt: string
}

export type MiniWorldChangesResponse = { worlds: MiniWorldChangeWorldDto[] }

let cache: { t: number; v: MiniWorldChangeWorldDto[] } | null = null
let inFlight: Promise<MiniWorldChangeWorldDto[]> | null = null

export async function getMiniWorldChanges(): Promise<MiniWorldChangeWorldDto[]> {
  const now = Date.now()
  if (cache && now - cache.t < TTL_MS) {
    return cache.v
  }
  if (inFlight) return inFlight

  const base = getServerApiOrigin()
  inFlight = (async () => {
    const res = await fetch(`${base}/api/mini-world-changes`, {
      next: { revalidate: 0 },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
    if (!res.ok) {
      throw new Error(`mini-world-changes: ${String(res.status)}`)
    }
    const body = (await res.json()) as MiniWorldChangesResponse
    cache = { t: Date.now(), v: body.worlds }
    inFlight = null
    return body.worlds
  })()

  try {
    return await inFlight
  } catch (err) {
    inFlight = null
    throw err
  }
}
