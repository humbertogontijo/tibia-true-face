import type { ReactNode } from 'react'
import { TibiaWikiCatalogProvider } from '@/components/tibia-wiki-catalog-provider'
import { getPublicWikiCatalog } from '@tibia-true-face/tibia-wiki'

export default function CharacterIdLayout({
  children,
}: Readonly<{
  children: ReactNode
}>) {
  const catalog = getPublicWikiCatalog()
  return <TibiaWikiCatalogProvider value={catalog}>{children}</TibiaWikiCatalogProvider>
}
