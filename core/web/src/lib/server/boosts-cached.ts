import 'server-only'
import { getServerApiOrigin } from './api-origin'

const TTL_MS = 60_000
const REQUEST_TIMEOUT_MS = 10_000

export type BoostedEntityDto = {
  name: string
  fileName: string | null
}

export type DailyBoostsDto = {
  boostedCreature: BoostedEntityDto | null
  boostedBoss: BoostedEntityDto | null
  observedAt: string | null
}

let cache: { t: number; v: DailyBoostsDto } | null = null
let inFlight: Promise<DailyBoostsDto> | null = null

const EMPTY: DailyBoostsDto = {
  boostedCreature: null,
  boostedBoss: null,
  observedAt: null,
}

export async function getDailyBoosts(): Promise<DailyBoostsDto> {
  const now = Date.now()
  if (cache && now - cache.t < TTL_MS) {
    return cache.v
  }
  if (inFlight) return inFlight

  const base = getServerApiOrigin()
  inFlight = (async () => {
    const res = await fetch(`${base}/api/boosts`, {
      next: { revalidate: 0 },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
    if (!res.ok) {
      throw new Error(`boosts: ${String(res.status)}`)
    }
    const body = (await res.json()) as DailyBoostsDto
    cache = { t: Date.now(), v: body }
    inFlight = null
    return body
  })()

  try {
    return await inFlight
  } catch (err) {
    inFlight = null
    throw err
  }
}

export function emptyDailyBoosts(): DailyBoostsDto {
  return EMPTY
}
