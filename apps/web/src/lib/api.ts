const base = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001'

/** Default browser/fetch wait for normal API calls (slow routes pass `timeoutMs` from `@tibiagram/shared` `LONG_HTTP_REQUEST_TIMEOUT_MS`). */
const DEFAULT_FETCH_TIMEOUT_MS = 30_000

export async function api<T>(
  path: string,
  init?: RequestInit & { timeoutMs?: number },
): Promise<{ data?: T; error?: string; status: number }> {
  const { timeoutMs = DEFAULT_FETCH_TIMEOUT_MS, ...rest } = init ?? {}
  const res = await fetch(`${base}${path}`, {
    ...rest,
    signal:
      rest.signal ??
      (typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal
        ? AbortSignal.timeout(timeoutMs)
        : undefined),
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...rest.headers,
    },
  })
  const json = (await res.json().catch(() => ({}))) as T & { error?: string }
  if (!res.ok) {
    return {
      status: res.status,
      error: (json as { error?: string }).error ?? res.statusText,
    }
  }
  return { data: json as T, status: res.status }
}
