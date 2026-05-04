'use client'

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { usePathname, useRouter } from '@/i18n/navigation'
import type { AuctionListingSnapshot } from '@/components/auction-view'
import {
  BazaarAdvancedFilters,
  BazaarBidSortFilters,
} from '@/components/bazaar-advanced-filters'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { useMediaQuery } from '@/hooks/use-media-query'
import { api } from '@/lib/api'
import { getPublicApiUrl } from '@/lib/public-api-url'
import type {
  AchievementSlugSourceRow,
  CharacterAchievementsResponse,
  PublicCharacter,
} from '@/lib/characterProfileTypes'
import {
  bazaarSortOrderOptions,
  BAZAAR_LIST_PAGE_SIZE,
  bazaarStateFromSearchParams,
  composeBazaarSort,
  defaultBazaarListFilters,
  filtersToPathQuery,
  parseBazaarSort,
  sanitizeBazaarWorldFilter,
  toBazaarAuctionsApiQuery,
  type BazaarListFilters,
  type BazaarSortDir,
  type BazaarSortField,
  type BazaarViewTab,
} from '@/lib/bazaar-auctions-query'
import { useTibiaWorldOptions } from '@/hooks/use-tibia-world-options'
import { BazaarAuctionListCard } from './bazaar-auction-list-card'
import { BazaarFilterSection } from './bazaar-filter-section'
import { BazaarProfileDialog } from './bazaar-profile-dialog'
import {
  bazaarFiltersFetchKey,
  type BazaarAuctionRow,
  type BazaarListMeta,
} from './bazaar-view-model'
import { useBazaarWikiPicks } from './use-bazaar-wiki-picks'
import { ChevronDown } from 'lucide-react'

export type { BazaarAuctionRow, BazaarListMeta } from './bazaar-view-model'

type Tab = BazaarViewTab

export function BazaarView(props: {
  initialCurrent: BazaarAuctionRow[]
  initialCurrentMeta: BazaarListMeta
  initialHistorical: BazaarAuctionRow[]
  initialHistoricalMeta: BazaarListMeta
  initialFilters: BazaarListFilters
  initialView: Tab
  initialPage: number
  worldOptions: string[]
}) {
  const t = useTranslations('bazaar')
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [tab, setTab] = useState<Tab>(props.initialView)
  const [filters, setFilters] = useState<BazaarListFilters>(props.initialFilters)
  const [current, setCurrent] = useState(props.initialCurrent)
  const [historical, setHistorical] = useState(props.initialHistorical)
  const [currentMeta, setCurrentMeta] = useState(props.initialCurrentMeta)
  const [historicalMeta, setHistoricalMeta] = useState(props.initialHistoricalMeta)
  const [listRefreshing, setListRefreshing] = useState(false)
  const [page, setPage] = useState(props.initialPage)
  const [advancedFiltersOpen, setAdvancedFiltersOpen] = useState(false)
  const [bazaarIntroOpen, setBazaarIntroOpen] = useState(false)
  const isMdUp = useMediaQuery('(min-width: 768px)')
  const skipFiltersEffectRef = useRef(true)
  const isApplyingUrlRef = useRef(false)
  const bazaarSearchParamsHydratedRef = useRef(false)
  const lastBazaarFetchFiltersKeyRef = useRef('')
  const pageRef = useRef(props.initialPage)
  pageRef.current = page

  const [profileOpen, setProfileOpen] = useState(false)
  const [profileLoading, setProfileLoading] = useState(false)
  const [profileError, setProfileError] = useState<string | null>(null)
  const [profileListingAuction, setProfileListingAuction] =
    useState<AuctionListingSnapshot | null>(null)
  const [profileCharacter, setProfileCharacter] = useState<PublicCharacter | null>(null)
  const [rawProfileAchievements, setRawProfileAchievements] = useState<
    AchievementSlugSourceRow[]
  >([])

  const tierLabel = useCallback(
    (tier: number) =>
      tier === 0 ? t('outfitTierBase') : t('outfitTierAddon', { n: tier }),
    [t],
  )

  const {
    wikiCatalog,
    achievementPickItems,
    bestiaryPickItems,
    bosstiaryPickItems,
    outfitPickItems,
    storeOutfitPickItems,
    outfitTradeRarityPopulationPct,
    mountPickItems,
    storeMountPickItems,
    questPickItems,
    featuredItemPickItems,
    itemTradeRarityPopulationPct,
  } = useBazaarWikiPicks(tierLabel)

  const worldOptions = useTibiaWorldOptions(props.worldOptions)
  const worldNameSet = useMemo(() => new Set(worldOptions), [worldOptions])

  /** Latest sort/filters for URL sync from effects. */
  const filtersRef = useRef(props.initialFilters)
  const tabRef = useRef<Tab>(props.initialView)
  filtersRef.current = filters
  tabRef.current = tab

  const refetch = useCallback(async (
    filterOverride?: BazaarListFilters,
    pageOverride?: number,
  ) => {
    const base = getPublicApiUrl()
    const f = filterOverride ?? filtersRef.current
    const pg = pageOverride ?? pageRef.current
    setListRefreshing(true)
    try {
      const [c, h] = await Promise.all([
        fetch(
          `${base}/api/bazaar/auctions?${toBazaarAuctionsApiQuery('current', f, pg)}`,
        ).then((r) => r.json()) as Promise<{
          auctions?: BazaarAuctionRow[]
          total?: number
          truncated?: boolean
        }>,
        fetch(
          `${base}/api/bazaar/auctions?${toBazaarAuctionsApiQuery('historical', f, pg)}`,
        ).then((r) => r.json()) as Promise<{
          auctions?: BazaarAuctionRow[]
          total?: number
          truncated?: boolean
        }>,
      ])
      const curA = c.auctions ?? []
      const histA = h.auctions ?? []
      setCurrent(curA)
      setHistorical(histA)
      setCurrentMeta({
        total: typeof c.total === 'number' ? c.total : curA.length,
        truncated: Boolean(c.truncated),
      })
      setHistoricalMeta({
        total: typeof h.total === 'number' ? h.total : histA.length,
        truncated: Boolean(h.truncated),
      })
    } catch {
      /* ignore */
    } finally {
      setListRefreshing(false)
    }
  }, [])

  const filtersKey = JSON.stringify(filters)

  useLayoutEffect(() => {
    router.replace(
      `${pathname}${filtersToPathQuery(props.initialFilters, props.initialView, props.initialPage)}`,
      { scroll: false },
    )
    // One-time hydration: persist current state (from SSR / URL) into the address bar.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- initial render only
  }, [])

  useEffect(() => {
    let show = true
    try {
      show = localStorage.getItem('tibiaTrueFace:bazaarIntroDismissed:v1') !== '1'
    } catch {
      /* private mode */
    }
    setBazaarIntroOpen(show)
  }, [])

  useEffect(() => {
    const sp = Object.fromEntries(searchParams.entries())
    const { filters: nextFilters, view: nextView, page: urlPage } =
      bazaarStateFromSearchParams(sp)
    const world =
      worldNameSet.size === 0
        ? nextFilters.world.trim()
        : sanitizeBazaarWorldFilter(nextFilters.world, worldNameSet)
    const merged: BazaarListFilters = { ...nextFilters, world }
    isApplyingUrlRef.current = true
    setFilters((prev) =>
      JSON.stringify(prev) === JSON.stringify(merged) ? prev : merged,
    )
    setTab((prev) => (prev === nextView ? prev : nextView))
    setPage((prev) => (prev === urlPage ? prev : urlPage))
    queueMicrotask(() => {
      isApplyingUrlRef.current = false
    })

    const fetchKey = bazaarFiltersFetchKey(merged, urlPage)
    if (!bazaarSearchParamsHydratedRef.current) {
      bazaarSearchParamsHydratedRef.current = true
      lastBazaarFetchFiltersKeyRef.current = fetchKey
      return
    }
    if (fetchKey !== lastBazaarFetchFiltersKeyRef.current) {
      lastBazaarFetchFiltersKeyRef.current = fetchKey
      void refetch(merged, urlPage)
    }
  }, [searchParams, worldNameSet, refetch])

  useEffect(() => {
    if (worldNameSet.size === 0) return
    setFilters((f) => {
      const w = sanitizeBazaarWorldFilter(f.world, worldNameSet)
      return w === f.world ? f : { ...f, world: w }
    })
  }, [worldNameSet])

  useEffect(() => {
    if (skipFiltersEffectRef.current) {
      skipFiltersEffectRef.current = false
      return
    }
    router.replace(
      `${pathname}${filtersToPathQuery(filtersRef.current, tabRef.current, 1)}`,
      { scroll: false },
    )
  }, [filtersKey, tab, pathname, router])

  const parsedSort = useMemo(() => parseBazaarSort(filters.sort), [filters.sort])
  const sortOrderChoices = useMemo(
    () => bazaarSortOrderOptions(parsedSort.field),
    [parsedSort.field],
  )

  const onSortFieldChange = useCallback((field: BazaarSortField) => {
    setFilters((f) => {
      const { order: prevOrder } = parseBazaarSort(f.sort)
      const opts = bazaarSortOrderOptions(field)
      const allowed = new Set(opts.map((o) => o.value))
      const nextOrder: BazaarSortDir = allowed.has(prevOrder)
        ? prevOrder
        : (opts[0]?.value ?? 'asc')
      return { ...f, sort: composeBazaarSort(field, nextOrder) }
    })
  }, [])

  const onSortOrderChange = useCallback((order: BazaarSortDir) => {
    setFilters((f) => {
      const { field } = parseBazaarSort(f.sort)
      return { ...f, sort: composeBazaarSort(field, order) }
    })
  }, [])

  const rows = tab === 'current' ? current : historical
  const tabMeta = tab === 'current' ? currentMeta : historicalMeta

  const totalPages = Math.max(
    1,
    Math.ceil((tabMeta.total || 0) / BAZAAR_LIST_PAGE_SIZE),
  )

  /** If results shrink, fix the URL first; `searchParams` then syncs `page` state. */
  useEffect(() => {
    const sp = Object.fromEntries(searchParams.entries())
    const { page: urlPage } = bazaarStateFromSearchParams(sp)
    const clamped = Math.min(urlPage, totalPages)
    if (urlPage !== clamped) {
      router.replace(
        `${pathname}${filtersToPathQuery(filtersRef.current, tabRef.current, clamped)}`,
        { scroll: false },
      )
    }
  }, [totalPages, searchParams, pathname, router])

  const safePage = Math.min(page, totalPages)
  const pageStart = (safePage - 1) * BAZAAR_LIST_PAGE_SIZE
  const pageRows = rows

  const loadProfile = useCallback(async (characterId: string) => {
    setProfileLoading(true)
    setProfileError(null)
    setProfileCharacter(null)
    setRawProfileAchievements([])
    const [ch, ach] = await Promise.all([
      api<PublicCharacter>(`/characters/${encodeURIComponent(characterId)}`),
      api<CharacterAchievementsResponse>(
        `/characters/${encodeURIComponent(characterId)}/achievements`,
      ),
    ])
    if (ch.error || !ch.data) {
      setProfileError(ch.error ?? t('loadFailed'))
      setProfileLoading(false)
      return
    }
    setProfileCharacter(ch.data)
    setRawProfileAchievements(ach.data?.slugSources ?? [])
    setProfileLoading(false)
  }, [t])

  const openProfile = useCallback(
    (row: BazaarAuctionRow) => {
      const id = row.character.id
      if (!id) return
      setProfileOpen(true)
      setProfileListingAuction({
        auctionEnd: row.auctionEnd,
        bidValue: row.bidValue,
        hasBeenBidded: row.hasBeenBidded ?? null,
        live: tab === 'current',
      })
      void loadProfile(id)
    },
    [loadProfile, tab],
  )

  const onProfileOpenChange = useCallback((open: boolean) => {
    setProfileOpen(open)
    if (!open) {
      setProfileLoading(false)
      setProfileError(null)
      setProfileListingAuction(null)
      setProfileCharacter(null)
      setRawProfileAchievements([])
    }
  }, [])

  return (
    <div className="mx-auto w-full max-w-[min(100%,120rem)] space-y-3 md:space-y-10">
      <header className="fan-surface relative overflow-hidden px-3 py-5 sm:px-4 sm:py-6 md:px-5 md:py-7">
        <div className="pointer-events-none absolute inset-0 fan-hero-glow opacity-90" aria-hidden />
        <div className="relative space-y-2">
          <p className="text-xs font-bold uppercase tracking-[0.25em] text-accent">{t('eyebrow')}</p>
          <h1 className="text-2xl font-bold text-primary md:text-3xl">{t('title')}</h1>
          <p className="max-w-4xl text-base leading-relaxed text-muted-foreground">
            {t('description')}
          </p>
        </div>
      </header>

      {bazaarIntroOpen ? (
        <Card className="mx-auto w-full max-w-[min(100%,120rem)] border-2 border-dashed border-border bg-muted/20">
          <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between md:p-5">
            <div className="space-y-1 text-sm">
              <p className="font-semibold">{t('introTitle')}</p>
              <p className="max-w-prose text-muted-foreground">{t('introBody')}</p>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="shrink-0"
              onClick={() => {
                try {
                  localStorage.setItem('tibiaTrueFace:bazaarIntroDismissed:v1', '1')
                } catch {
                  /* ignore */
                }
                setBazaarIntroOpen(false)
              }}
            >
              {t('introDismiss')}
            </Button>
          </CardContent>
        </Card>
      ) : null}

      <div className="fan-surface space-y-3 p-2 sm:space-y-4 sm:p-4 md:p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {t('refine')}
            </p>
            <p className="text-sm font-medium text-foreground">{t('filtersTitle')}</p>
          </div>
          <div className="flex items-center gap-2">
            {listRefreshing ? (
              <span className="text-xs text-muted-foreground">{t('updating')}</span>
            ) : null}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setFilters({ ...defaultBazaarListFilters })}
            >
              {t('clear')}
            </Button>
          </div>
        </div>

        <div className="space-y-2 sm:space-y-3">
          <BazaarFilterSection title={t('groupListing')} hint={t('groupListingHint')}>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant={tab === 'current' ? 'default' : 'outline'}
                size="sm"
                onClick={() => {
                  setPage(1)
                  setTab('current')
                }}
              >
                {t('current', { count: currentMeta.total.toLocaleString() })}
              </Button>
              <Button
                type="button"
                variant={tab === 'historical' ? 'default' : 'outline'}
                size="sm"
                onClick={() => {
                  setPage(1)
                  setTab('historical')
                }}
              >
                {t('historical', { count: historicalMeta.total.toLocaleString() })}
              </Button>
            </div>
          </BazaarFilterSection>

          <BazaarBidSortFilters
            compact={!isMdUp}
            filters={filters}
            setFilters={setFilters}
            parsedSort={parsedSort}
            sortOrderChoices={sortOrderChoices}
            onSortFieldChange={onSortFieldChange}
            onSortOrderChange={onSortOrderChange}
          />

          <details
            className="group overflow-hidden  border-2 border-border/70 bg-muted/10"
            open={advancedFiltersOpen ? true : undefined}
            onToggle={(e) => setAdvancedFiltersOpen(e.currentTarget.open)}
          >
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-2.5 py-2.5 text-sm font-semibold text-foreground marker:content-none md:px-3 md:py-3 [&::-webkit-details-marker]:hidden">
              <span>{t('filtersAdvancedToggle')}</span>
              <ChevronDown
                className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180"
                aria-hidden
              />
            </summary>
            <Card className="w-full max-w-full gap-0 py-0 sm:gap-0 sm:py-0">
              <CardContent className="space-y-2 px-2 pb-2.5 pt-2.5 sm:space-y-3 sm:px-3 sm:pb-3 sm:pt-3 md:space-y-4 md:px-4 md:pb-4 md:pt-4">
                <BazaarAdvancedFilters
                  compact={!isMdUp}
                  filters={filters}
                  setFilters={setFilters}
                  worldOptions={worldOptions}
                  worldNameSet={worldNameSet}
                  wikiCatalog={wikiCatalog}
                  achievementPickItems={achievementPickItems}
                  bestiaryPickItems={bestiaryPickItems}
                  bosstiaryPickItems={bosstiaryPickItems}
                  outfitPickItems={outfitPickItems}
                  storeOutfitPickItems={storeOutfitPickItems}
                  outfitTradeRarityPopulationPct={outfitTradeRarityPopulationPct}
                  mountPickItems={mountPickItems}
                  storeMountPickItems={storeMountPickItems}
                  questPickItems={questPickItems}
                  featuredItemPickItems={featuredItemPickItems}
                  itemTradeRarityPopulationPct={itemTradeRarityPopulationPct}
                />
              </CardContent>
            </Card>
          </details>
        </div>
      </div>

      <BazaarAuctionListCard
        tab={tab}
        tabMeta={tabMeta}
        rows={rows}
        pageRows={pageRows}
        pageStart={pageStart}
        totalPages={totalPages}
        safePage={safePage}
        onOpenProfile={openProfile}
        onPrevPage={() => {
          const next = Math.max(1, safePage - 1)
          router.replace(
            `${pathname}${filtersToPathQuery(filters, tab, next)}`,
            { scroll: false },
          )
        }}
        onNextPage={() => {
          const next = Math.min(totalPages, safePage + 1)
          router.replace(
            `${pathname}${filtersToPathQuery(filters, tab, next)}`,
            { scroll: false },
          )
        }}
      />

      <BazaarProfileDialog
        open={profileOpen}
        onOpenChange={onProfileOpenChange}
        profileLoading={profileLoading}
        profileError={profileError}
        profileCharacter={profileCharacter}
        rawProfileAchievements={rawProfileAchievements}
        profileListingAuction={profileListingAuction}
      />
    </div>
  )
}
