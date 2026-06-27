'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import type { PublicWikiCatalog } from '@tibia-true-face/tibia-wiki'

type TibiaWikiCatalogContextValue = {
  catalog: PublicWikiCatalog | null
  loading: boolean
  ensureLoaded: () => void
}

const TibiaWikiCatalogContext = createContext<TibiaWikiCatalogContextValue>({
  catalog: null,
  loading: false,
  ensureLoaded: () => {},
})

export function useTibiaWikiCatalog(options?: { enabled?: boolean }): PublicWikiCatalog | null {
  const enabled = options?.enabled ?? true
  const { catalog, ensureLoaded } = useContext(TibiaWikiCatalogContext)
  useEffect(() => {
    if (enabled) ensureLoaded()
  }, [enabled, ensureLoaded])
  return catalog
}

export function useTibiaWikiCatalogLoading(options?: { enabled?: boolean }): boolean {
  const enabled = options?.enabled ?? true
  const { loading, ensureLoaded } = useContext(TibiaWikiCatalogContext)
  useEffect(() => {
    if (enabled) ensureLoaded()
  }, [enabled, ensureLoaded])
  return enabled ? loading : false
}

export function TibiaWikiCatalogProvider({ children }: { children: ReactNode }) {
  const [catalog, setCatalog] = useState<PublicWikiCatalog | null>(null)
  const [loading, setLoading] = useState(false)
  const fetchStartedRef = useRef(false)

  const ensureLoaded = useCallback(() => {
    if (fetchStartedRef.current) return
    fetchStartedRef.current = true
    setLoading(true)
    fetch('/api/wiki/catalog/lite')
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status))
        return r.json() as Promise<PublicWikiCatalog>
      })
      .then((data) => {
        if (data?.achievements && data?.outfits) {
          setCatalog(data)
        }
      })
      .catch(() => {})
      .finally(() => {
        setLoading(false)
      })
  }, [])

  return (
    <TibiaWikiCatalogContext.Provider value={{ catalog, loading, ensureLoaded }}>
      {children}
    </TibiaWikiCatalogContext.Provider>
  )
}
