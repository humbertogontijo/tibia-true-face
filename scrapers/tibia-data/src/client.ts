import { TIBIADATA_V4_BASE } from './constants'

export async function fetchTibiaDataJson<T>(path: string): Promise<T> {
  const url = `${TIBIADATA_V4_BASE}${path.startsWith('/') ? path : `/${path}`}`
  const res = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(30_000),
  })
  if (!res.ok) throw new Error(`${url} -> ${res.status}`)
  return res.json() as Promise<T>
}
