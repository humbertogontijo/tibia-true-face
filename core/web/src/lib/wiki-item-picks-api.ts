import type { BazaarCatalogPickItem } from '@/components/bazaar-catalog-multi-select'

export type WikiItemPickSearchResult = {
  items: BazaarCatalogPickItem[]
  upgradeClassById: Record<string, number | null>
}

export async function fetchWikiItemPicks(opts: {
  q?: string
  ids?: readonly string[]
  limit?: number
}): Promise<WikiItemPickSearchResult> {
  const params = new URLSearchParams()
  if (opts.q?.trim()) params.set('q', opts.q.trim())
  if (opts.ids?.length) params.set('ids', opts.ids.join(','))
  if (opts.limit != null) params.set('limit', String(opts.limit))
  const qs = params.toString()
  const r = await fetch(`/api/wiki/picks/items${qs ? `?${qs}` : ''}`)
  if (!r.ok) throw new Error(String(r.status))
  return r.json() as Promise<WikiItemPickSearchResult>
}

export async function fetchWikiItemUpgradeClassById(
  ids: readonly string[],
): Promise<Record<string, number | null>> {
  if (!ids.length) return {}
  const params = new URLSearchParams({ ids: ids.join(',') })
  const r = await fetch(`/api/wiki/items/upgrade-class?${params}`)
  if (!r.ok) throw new Error(String(r.status))
  const data = (await r.json()) as { upgradeClassById?: Record<string, number | null> }
  return data.upgradeClassById ?? {}
}
