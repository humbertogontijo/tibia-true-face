import 'server-only'
import { getServerApiOrigin } from './api-origin'

const TTL_MS = 30_000
const REQUEST_TIMEOUT_MS = 10_000

export type RaidAnnouncementDto = {
  raidId: string
  announcementDate: string
  startDate: string
  areaName: string
  subareaName: string
  ruleIds: string[]
}

export type RaidWorldDto = {
  worldName: string
  announcements: RaidAnnouncementDto[]
  observedAt: string
}

export type RaidsResponse = { worlds: RaidWorldDto[] }

let cache: { t: number; v: RaidWorldDto[] } | null = null
let inFlight: Promise<RaidWorldDto[]> | null = null

export async function getRaids(): Promise<RaidWorldDto[]> {
  const now = Date.now()
  if (cache && now - cache.t < TTL_MS) {
    return cache.v
  }
  if (inFlight) return inFlight

  const base = getServerApiOrigin()
  inFlight = (async () => {
    const res = await fetch(`${base}/api/raids`, {
      next: { revalidate: 0 },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
    if (!res.ok) {
      throw new Error(`raids: ${String(res.status)}`)
    }
    const body = (await res.json()) as RaidsResponse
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
