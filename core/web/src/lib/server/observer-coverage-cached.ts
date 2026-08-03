import 'server-only'
import { getServerApiOrigin } from './api-origin'
import type { ObserverCoverageDto } from '../observer-coverage'

export type { ObserverCoverageDto, ObserverWorldCoverageDto } from '../observer-coverage'
export { coverageForWorld, emptyObserverCoverage } from '../observer-coverage'

const TTL_MS = 30_000
const REQUEST_TIMEOUT_MS = 10_000

let cache: { t: number; v: ObserverCoverageDto } | null = null
let inFlight: Promise<ObserverCoverageDto> | null = null

export async function getObserverCoverage(): Promise<ObserverCoverageDto> {
  const now = Date.now()
  if (cache && now - cache.t < TTL_MS) {
    return cache.v
  }
  if (inFlight) return inFlight

  const base = getServerApiOrigin()
  inFlight = (async () => {
    const res = await fetch(`${base}/api/observer/coverage`, {
      next: { revalidate: 0 },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
    if (!res.ok) {
      throw new Error(`observer/coverage: ${String(res.status)}`)
    }
    const body = (await res.json()) as ObserverCoverageDto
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
