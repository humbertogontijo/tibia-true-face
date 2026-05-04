'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type { RarityCatalogMetric } from '@tibia-true-face/shared'
import { useTibiaWikiCatalog } from '@/components/tibia-wiki-catalog-provider'
import type { DomainRarityPopulationSnapshot } from '@/lib/domain-rarity-population-types'
import { mergeRarityPopulationWithWikiZeros } from '@/lib/rarityPopulationWikiMerge'
import { getPublicApiUrl } from '@/lib/public-api-url'

const DomainRarityPopulationContext = createContext<DomainRarityPopulationSnapshot | null>(null)

export function DomainRarityPopulationProvider({ children }: { children: ReactNode }) {
  const [snapshot, setSnapshot] = useState<DomainRarityPopulationSnapshot | null>(null)

  useEffect(() => {
    const base = getPublicApiUrl()
    let cancelled = false
    fetch(`${base}/api/bazaar/rarity-snapshot`)
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status))
        return r.json() as Promise<DomainRarityPopulationSnapshot>
      })
      .then((data) => {
        if (!cancelled && data?.byMetric && typeof data.totalCharacters === 'number') {
          setSnapshot(data)
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <DomainRarityPopulationContext.Provider value={snapshot}>
      {children}
    </DomainRarityPopulationContext.Provider>
  )
}

export function useDomainRarityPopulationSnapshot(): DomainRarityPopulationSnapshot | null {
  return useContext(DomainRarityPopulationContext)
}

/**
 * Population % (0–100) for one catalog key after snapshot load.
 * Missing `rarity_catalog` rows are treated as **0** (no holders).
 */
export function useDomainRarityPopulationPct(
  metric: RarityCatalogMetric | undefined,
  key: string | null | undefined,
): number | undefined {
  const snap = useContext(DomainRarityPopulationContext)
  return useMemo(() => {
    if (!metric || !key || !snap?.byMetric) return undefined
    return snap.byMetric[metric]?.[key] ?? 0
  }, [snap, metric, key])
}

/**
 * Full map for a metric: every TibiaWiki key for that metric is present, with **0** when absent from `rarity_catalog`.
 */
export function useDomainRarityMetricMap(
  metric: RarityCatalogMetric | undefined,
): Record<string, number> | undefined {
  const snap = useContext(DomainRarityPopulationContext)
  const wiki = useTibiaWikiCatalog()
  return useMemo(() => {
    if (!metric || !snap?.byMetric) return undefined
    return mergeRarityPopulationWithWikiZeros(snap, metric, wiki)
  }, [snap, metric, wiki])
}

/**
 * Prefer per-response `primary` (e.g. character JSON); fall back to global snapshot after load.
 */
export function useMergedPopulationPct(
  metric: RarityCatalogMetric | undefined,
  key: string | null | undefined,
  primary: number | null | undefined,
): number | undefined {
  const globalPct = useDomainRarityPopulationPct(metric, key)
  return useMemo(() => {
    if (primary != null && !Number.isNaN(primary)) return primary
    return globalPct
  }, [primary, globalPct])
}

export function useMergedPopulationPctGetter(): (
  metric: RarityCatalogMetric,
  key: string | undefined | null,
  primary: number | null | undefined,
) => number | undefined {
  const snap = useContext(DomainRarityPopulationContext)
  return useCallback(
    (metric: RarityCatalogMetric, key: string | null | undefined, primary: number | null | undefined) => {
      if (primary != null && !Number.isNaN(primary)) return primary
      if (!key || !snap?.byMetric) return undefined
      return snap.byMetric[metric]?.[key] ?? 0
    },
    [snap],
  )
}
