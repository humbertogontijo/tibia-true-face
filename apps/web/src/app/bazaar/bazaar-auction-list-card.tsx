'use client'

import { useTranslations } from 'next-intl'
import {
  AuctionCard,
} from '@/components/character-card'
import { CharacterCardBazaarMenu } from '@/components/character-card-menus'
import {
  BazaarAuctionFeaturedItems,
  BazaarAuctionInsights,
} from '@/components/bazaar-auction-insights'
import { BazaarAuctionMetaGrid } from '@/components/bazaar-auction-meta-grid'
import { CharacterSkillBars } from '@/components/character-skill-bars'
import { LazyMountWhenVisible } from '@/components/lazy-mount-when-visible'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { BAZAAR_LIST_PAGE_SIZE } from '@/lib/bazaar-auctions-query'
import type { BazaarViewTab } from '@/lib/bazaar-auctions-query'
import { auctionToCardModel, type BazaarAuctionRow } from './bazaar-view-model'

export function BazaarAuctionListCard(props: {
  tab: BazaarViewTab
  tabMeta: { total: number; truncated: boolean }
  rows: BazaarAuctionRow[]
  pageRows: BazaarAuctionRow[]
  pageStart: number
  totalPages: number
  safePage: number
  onOpenProfile: (row: BazaarAuctionRow) => void
  onPrevPage: () => void
  onNextPage: () => void
}) {
  const t = useTranslations('bazaar')
  const {
    tab,
    tabMeta,
    rows,
    pageRows,
    pageStart,
    totalPages,
    safePage,
    onOpenProfile,
    onPrevPage,
    onNextPage,
  } = props

  return (
    <Card size="sm" className="flex flex-col">
      <CardHeader>
        <CardTitle className="text-xl font-bold">
          {tab === 'current' ? t('currentAuctions') : t('historicalAuctions')}
        </CardTitle>
        <CardDescription className="space-y-1">
          <span>{t('liveUpdates')}</span>
          {tabMeta.truncated ? (
            <span className="block text-amber-700 dark:text-amber-400">
              {t('truncated', {
                shown: Math.min(
                  pageStart + rows.length,
                  tabMeta.total,
                ).toLocaleString(),
                total: tabMeta.total.toLocaleString(),
              })}
            </span>
          ) : null}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 sm:space-y-5">
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('noAuctions')}</p>
        ) : (
          <div className="grid w-full gap-2 sm:gap-2.5 lg:gap-3 [grid-template-columns:repeat(auto-fill,minmax(min(100%,18rem),1fr))]">
            {pageRows.map((row) => {
              const cardModel = auctionToCardModel(row)
              return (
                <LazyMountWhenVisible
                  key={`${tab}-${row.auctionId}`}
                  className="flex min-h-0 w-full min-w-0 flex-col"
                >
                  <Card
                    className="flex min-h-0 w-full flex-1 flex-col gap-0 overflow-hidden rounded-sm border border-border/55 bg-card py-0 shadow-sm ring-1 ring-black/[0.04] transition-colors hover:border-border hover:bg-muted/10 sm:py-0 sm:gap-0 dark:ring-white/[0.06] dark:hover:bg-muted/15"
                  >
                    <CardContent className="flex-1 p-0">
                      <AuctionCard
                        character={cardModel}
                        onCardClick={
                          row.character.id ? () => onOpenProfile(row) : undefined
                        }
                        menu={
                          <CharacterCardBazaarMenu
                            character={cardModel}
                            auctionId={row.auctionId}
                            linkedCharacterId={row.character.id}
                          />
                        }
                      />
                    </CardContent>
                    <CardFooter className="flex flex-col border-t border-border/45 bg-muted/15 p-0 px-2 pt-1.5 dark:bg-muted/10 sm:px-2.5 sm:pt-2">
                      <BazaarAuctionMetaGrid
                        auctionEnd={row.auctionEnd}
                        bidValue={row.bidValue}
                        hasBeenBidded={row.hasBeenBidded}
                        live={tab === 'current'}
                      />
                    </CardFooter>
                    <CardFooter className="flex min-h-0 min-w-0 flex-col gap-1.5 border-t border-border/45 bg-muted/15 p-0 px-2 pb-2 pt-1.5 dark:bg-muted/10 sm:gap-2 sm:px-2.5 sm:pb-2.5 sm:pt-2">
                      <BazaarAuctionFeaturedItems character={row.character} />
                      <CharacterSkillBars
                        skills={row.character.skills}
                        density="compact"
                        className="border-t border-border/40 pt-1.5 sm:pt-2"
                      />
                      <BazaarAuctionInsights character={row.character} />
                    </CardFooter>
                  </Card>
                </LazyMountWhenVisible>
              )
            })}
          </div>
        )}
      </CardContent>
      {rows.length > 0 && totalPages > 1 ? (
        <CardFooter className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 bg-transparent p-0 pt-4 sm:px-0">
          <p className="text-sm text-muted-foreground">
            {t('showingRange', {
              from: String(tabMeta.total === 0 ? 0 : pageStart + 1),
              to: String(
                Math.min(pageStart + BAZAAR_LIST_PAGE_SIZE, tabMeta.total),
              ),
              total: String(tabMeta.total),
            })}
          </p>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={safePage <= 1}
              onClick={onPrevPage}
            >
              {t('previous')}
            </Button>
            <span className="text-sm tabular-nums text-muted-foreground">
              {t('pageOf', { page: safePage, total: totalPages })}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={safePage >= totalPages}
              onClick={onNextPage}
            >
              {t('next')}
            </Button>
          </div>
        </CardFooter>
      ) : null}
    </Card>
  )
}
