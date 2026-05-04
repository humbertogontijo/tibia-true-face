'use client'

import { createContext, useContext } from 'react'
import type { PublicWikiCatalog } from '@tibia-true-face/tibia-wiki'

const TibiaWikiCatalogContext = createContext<PublicWikiCatalog | null>(null)

export function useTibiaWikiCatalog(): PublicWikiCatalog | null {
  return useContext(TibiaWikiCatalogContext)
}

export function TibiaWikiCatalogProvider({
  children,
  value,
}: {
  children: React.ReactNode
  value: PublicWikiCatalog | null
}) {
  return (
    <TibiaWikiCatalogContext.Provider value={value}>{children}</TibiaWikiCatalogContext.Provider>
  )
}
