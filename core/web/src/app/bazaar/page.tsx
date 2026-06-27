import { Suspense } from 'react'
import { getTranslations } from 'next-intl/server'
import { BazaarView, type BazaarAuctionRow } from './bazaar-view'
import {
  bazaarStateFromSearchParams,
  sanitizeBazaarWorldFilter,
  toBazaarAuctionsApiQuery,
  type BazaarListFilters,
  type BazaarViewTab,
} from '@/lib/bazaar-auctions-query'
import { getTibiaWorldNameOptions } from '@/lib/getTibiaWorldNameOptions'
import { getServerApiOrigin } from '@/lib/server/api-origin'
import { getPublicWikiCatalogLite } from '@tibia-true-face/tibia-wiki'

async function fetchAuctions(
  scope: 'current' | 'historical',
  filters: BazaarListFilters,
  page: number,
  pageSize?: number,
): Promise<{ auctions: BazaarAuctionRow[]; total: number; truncated: boolean }> {
  const base = getServerApiOrigin()
  const qs = toBazaarAuctionsApiQuery(scope, filters, page, pageSize)
  try {
    const res = await fetch(`${base}/api/bazaar/auctions?${qs}`, {
      cache: 'no-store',
    })
    if (!res.ok) return { auctions: [], total: 0, truncated: false }
    const j = (await res.json()) as {
      auctions?: BazaarAuctionRow[]
      total?: number
      truncated?: boolean
    }
    const auctions = j.auctions ?? []
    const total = typeof j.total === 'number' ? j.total : auctions.length
    return {
      auctions,
      total,
      truncated: Boolean(j.truncated),
    }
  } catch {
    /* API unreachable during SSR / dev (ECONNREFUSED, connection closed, etc.) */
    return { auctions: [], total: 0, truncated: false }
  }
}

export default async function BazaarPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const sp = await searchParams
  const wikiCatalog = getPublicWikiCatalogLite()
  const { filters: rawFilters, view, page: initialPage } = bazaarStateFromSearchParams(
    sp,
    wikiCatalog,
  )
  const worldOptions = getTibiaWorldNameOptions()
  const worldSet = new Set(worldOptions)
  const filters: BazaarListFilters = {
    ...rawFilters,
    world: sanitizeBazaarWorldFilter(rawFilters.world, worldSet),
  }

  const primaryScope: BazaarViewTab = view === 'historical' ? 'historical' : 'current'
  const secondaryScope: BazaarViewTab = primaryScope === 'current' ? 'historical' : 'current'

  const [primary, secondaryMeta] = await Promise.all([
    fetchAuctions(primaryScope, filters, initialPage),
    fetchAuctions(secondaryScope, filters, 1, 1),
  ])

  const initialCurrent =
    primaryScope === 'current'
      ? primary
      : { auctions: [], total: secondaryMeta.total, truncated: secondaryMeta.truncated }
  const initialHistorical =
    primaryScope === 'historical'
      ? primary
      : { auctions: [], total: secondaryMeta.total, truncated: secondaryMeta.truncated }

  const t = await getTranslations('bazaar')

  return (
    <Suspense
      fallback={
        <div className="mx-auto w-full max-w-[min(100%,120rem)] py-10 text-sm text-muted-foreground sm:py-12">{t('pageLoading')}</div>
      }
    >
      <BazaarView
        initialCurrent={initialCurrent.auctions}
        initialCurrentMeta={{
          total: initialCurrent.total,
          truncated: initialCurrent.truncated,
        }}
        initialHistorical={initialHistorical.auctions}
        initialHistoricalMeta={{
          total: initialHistorical.total,
          truncated: initialHistorical.truncated,
        }}
        initialFilters={filters}
        initialView={view}
        initialPage={initialPage}
        worldOptions={worldOptions}
      />
    </Suspense>
  )
}
