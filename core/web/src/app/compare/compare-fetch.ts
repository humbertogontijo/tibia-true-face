import { LONG_HTTP_REQUEST_TIMEOUT_MS } from '@tibia-true-face/shared'
import { api } from '@/lib/api'
import type { CompareCompendiumResponse } from '@/lib/compareTypes'

export async function fetchCompareCompendium(
  aId: string,
  bId: string | null,
): Promise<{ data: CompareCompendiumResponse | null; error: string | null }> {
  if (bId) {
    const cmp = await api<CompareCompendiumResponse>(
      `/characters/${encodeURIComponent(aId)}/compare/${encodeURIComponent(bId)}`,
      { timeoutMs: LONG_HTTP_REQUEST_TIMEOUT_MS },
    )
    if (cmp.error) return { data: null, error: cmp.error }
    return { data: cmp.data ?? null, error: null }
  }
  const cmp = await api<CompareCompendiumResponse>(
    `/characters/${encodeURIComponent(aId)}/compare`,
    { timeoutMs: LONG_HTTP_REQUEST_TIMEOUT_MS },
  )
  if (cmp.error) return { data: null, error: cmp.error }
  return { data: cmp.data ?? null, error: null }
}
