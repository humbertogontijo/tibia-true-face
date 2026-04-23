'use client'

import { useMemo, type ReactNode } from 'react'
import { Check, X } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { bazaarTradeItemKey } from '@tibiagram/shared'
import type {
  BazaarAuctionListCharacter,
  PublicCharacter,
} from '@/lib/characterProfileTypes'
import type { AuctionStatTone } from '@/lib/auctionStatTone'
import { auctionStatShell } from '@/lib/auctionStatTone'
import { characterTradeObjectGifUrl } from '@/lib/outfitLookTypes'
import { useMergedPopulationPctGetter } from '@/components/domain-rarity-population-provider'
import { useTibiaWikiCatalog } from '@/components/tibia-wiki-catalog-provider'
import { VisualSlot } from '@/components/visual-slot'
import {
  bazaarRaritySlotClass,
  bazaarRarityTextClass,
  effectiveBazaarItemPopulationPctForTint,
} from '@/lib/bazaarRarityStyle'
import { cn } from '@/lib/utils'

const FEATURED_ITEM_SLOTS = 4

function featuredItemsForDisplay(
  c: PublicCharacter | BazaarAuctionListCharacter,
): string[] {
  if ('featuredItems' in c) {
    return c.featuredItems
  }
  return ((c as PublicCharacter).items ?? [])
    .filter((s) => typeof s === 'string' && s.trim() !== '')
    .slice(0, FEATURED_ITEM_SLOTS)
}

function BoolChip({ label, on }: { label: string; on: boolean }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-0.5 rounded-md border px-1 py-px text-[0.6rem] font-medium sm:px-1.5 sm:py-0.5 sm:text-[0.65rem]',
        on
          ? 'border-emerald-500/35 bg-emerald-500/10 text-foreground'
          : 'border-border/60 bg-muted/30 text-muted-foreground',
      )}
    >
      {on ? (
        <Check className="h-2 w-2 shrink-0 text-emerald-600 dark:text-emerald-400 sm:h-2.5 sm:w-2.5" />
      ) : (
        <X className="h-2 w-2 shrink-0 opacity-50 sm:h-2.5 sm:w-2.5" />
      )}
      {label}
    </span>
  )
}

function InsightBlock({
  label,
  tone = 'neutral',
  span = 'half',
  className,
  children,
}: {
  label: string
  tone?: AuctionStatTone
  /** `full` spans both columns on sm+ (odd grid row or wardrobe strip). */
  span?: 'half' | 'full'
  className?: string
  children: ReactNode
}) {
  return (
    <div
      className={cn(
        'rounded-sm px-2 py-1.5 shadow-sm max-sm:px-1.5 max-sm:py-1 sm:px-2 sm:py-1.5',
        'min-w-0',
        span === 'full' && 'sm:col-span-2',
        auctionStatShell[tone],
        className,
      )}
    >
      <p className="text-[0.62rem] font-semibold uppercase tracking-wide text-muted-foreground sm:text-[0.65rem]">
        {label}
      </p>
      <div className="mt-0.5 min-h-0 space-y-0.5 sm:mt-0.5">{children}</div>
    </div>
  )
}

function hasBazaarListExtras(
  c: PublicCharacter | BazaarAuctionListCharacter,
): boolean {
  return c.profileAuctionEnd != null
}

function listOrFullOutfitCount(c: PublicCharacter | BazaarAuctionListCharacter): number {
  return 'outfitCount' in c ? c.outfitCount : (c.outfits ?? []).length
}

function listOrFullStoreOutfitCount(
  c: PublicCharacter | BazaarAuctionListCharacter,
): number {
  return 'storeOutfitCount' in c
    ? c.storeOutfitCount
    : (c.storeOutfits ?? []).length
}

function listOrFullMountCount(c: PublicCharacter | BazaarAuctionListCharacter): number {
  return 'mountCount' in c ? c.mountCount : (c.mounts ?? []).length
}

function listOrFullStoreMountCount(
  c: PublicCharacter | BazaarAuctionListCharacter,
): number {
  return 'storeMountCount' in c
    ? c.storeMountCount
    : (c.storeMounts ?? []).length
}

function listOrFullStoreLineCount(
  c: PublicCharacter | BazaarAuctionListCharacter,
): number {
  return 'storeLineCount' in c
    ? c.storeLineCount
    : (c.storeItems ?? []).length
}

export type BazaarAuctionFeaturedItemsProps = {
  character: PublicCharacter | BazaarAuctionListCharacter
  className?: string
}

/** Four fixed featured-item slots (empty or filled), between the character card and skill bars. */
export function BazaarAuctionFeaturedItems({
  character,
  className,
}: BazaarAuctionFeaturedItemsProps) {
  const mergePopulationPct = useMergedPopulationPctGetter()
  const wikiCatalog = useTibiaWikiCatalog()
  const itemLevelByClientId = useMemo(() => {
    const m = new Map<string, number>()
    for (const row of wikiCatalog?.items ?? []) {
      const k = bazaarTradeItemKey(row)
      if (k != null && row.levelrequired != null) m.set(k, row.levelrequired)
    }
    return m
  }, [wikiCatalog])
  if (!hasBazaarListExtras(character)) return null
  const ids = featuredItemsForDisplay(character)
  const popPcts =
    'featuredItemPopulationPcts' in character ? character.featuredItemPopulationPcts : undefined
  /** Four fixed slots (Tibia-style); unused cells stay empty. */
  const slots: (string | null)[] = Array.from(
    { length: FEATURED_ITEM_SLOTS },
    (_, i) => ids[i] ?? null,
  )

  return (
    <div
      className={cn(
        'grid w-full min-w-0 grid-cols-4 gap-1 border-t border-border/45 pt-1.5 sm:gap-1.5 sm:pt-2',
        className,
      )}
    >
      {slots.map((id, i) => (
        <VisualSlot
          key={i}
          className={cn(
            'grid aspect-square w-full min-w-0 place-content-center p-0.5 sm:p-1',
            id != null
              ? bazaarRaritySlotClass(
                  effectiveBazaarItemPopulationPctForTint(
                    mergePopulationPct('item', id, popPcts?.[i]) ?? 0,
                    itemLevelByClientId.get(id) ?? null,
                  ),
                )
              : '',
          )}
        >
          {id != null ? (
            // eslint-disable-next-line @next/next/no-img-element -- remote Tibia GIF
            <img
              src={characterTradeObjectGifUrl(id)}
              alt=""
              width={32}
              height={32}
              className="max-h-full max-w-full object-contain [image-rendering:pixelated]"
              loading="lazy"
              decoding="async"
            />
          ) : null}
        </VisualSlot>
      ))}
    </div>
  )
}

export type BazaarAuctionQuestLinesProps = {
  character: PublicCharacter | BazaarAuctionListCharacter
  className?: string
}

/** Comma-separated quest lines from the listing, tinted by population rarity when stats exist. */
export function BazaarAuctionQuestLines({
  character,
  className,
}: BazaarAuctionQuestLinesProps) {
  const mergePopulationPct = useMergedPopulationPctGetter()
  if (!hasBazaarListExtras(character)) return null
  const lines =
    'questLines' in character && Array.isArray(character.questLines)
      ? character.questLines
      : []
  const pcts =
    'questPopulationPcts' in character ? character.questPopulationPcts : undefined
  if (lines.length === 0) return null
  return (
    <div
      className={cn(
        'line-clamp-3 text-[0.62rem] leading-snug text-muted-foreground sm:text-[0.65rem]',
        className,
      )}
    >
      {lines.map((q, i) => (
        <span key={`${q}-${i}`}>
          {i > 0 ? <span className="text-muted-foreground/55"> · </span> : null}
          <span className={cn(bazaarRarityTextClass(mergePopulationPct('quest', q, pcts?.[i])))}>
            {q}
          </span>
        </span>
      ))}
    </div>
  )
}

export type BazaarAuctionInsightsProps = {
  character: PublicCharacter | BazaarAuctionListCharacter
  className?: string
}

/**
 * Bazaar listing stats: gems, hirelings, expansions (task/prey/charm), imbuements, wardrobe tallies.
 * Featured item sprites are rendered separately by {@link BazaarAuctionFeaturedItems}.
 */
export function BazaarAuctionInsights({ character, className }: BazaarAuctionInsightsProps) {
  const t = useTranslations('bazaarInsights')

  if (!hasBazaarListExtras(character)) return null

  const charmExp = character.charmExpansion === true
  const hunt = character.huntingSlot === true
  const prey = character.preySlot === true
  const hireC = character.hirelingCount ?? 0
  const hireJ = character.hirelingJobs ?? 0
  const hireO = character.hirelingOutfits ?? 0
  const imbuements = character.imbuements ?? []
  const outfitLen = listOrFullOutfitCount(character)
  const storeOutfitLen = listOrFullStoreOutfitCount(character)
  const mountLen = listOrFullMountCount(character)
  const storeMountLen = listOrFullStoreMountCount(character)
  const storeLineLen = listOrFullStoreLineCount(character)

  return (
    <div className={cn('min-w-0', className)}>
      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 sm:gap-1.5">
        <InsightBlock label={t('hirelings')} tone="blue">
          <p className="text-[0.65rem] leading-snug text-foreground sm:text-xs">
            <span className="font-semibold tabular-nums text-blue-900 dark:text-blue-300">
              {hireC}
            </span>
            <span className="text-muted-foreground"> · </span>
            <span className="text-muted-foreground">{t('jobs')} </span>
            <span className="font-semibold tabular-nums text-blue-900 dark:text-blue-300">
              {hireJ}
            </span>
            <span className="text-muted-foreground"> · </span>
            <span className="text-muted-foreground">{t('outfits')} </span>
            <span className="font-semibold tabular-nums text-blue-900 dark:text-blue-300">
              {hireO}
            </span>
          </p>
        </InsightBlock>

        <InsightBlock label={t('expansions')} tone="muted">
          <div className="flex flex-wrap gap-0.5 sm:gap-1">
            <BoolChip label={t('weeklyTask')} on={hunt} />
            <BoolChip label={t('preySlot')} on={prey} />
            <BoolChip label={t('charmExpansion')} on={charmExp} />
          </div>
        </InsightBlock>

        <InsightBlock label={t('imbuements')} tone="amber">
          <p className="text-sm font-semibold tabular-nums leading-none text-amber-900 dark:text-amber-300 sm:text-base">
            {imbuements.length.toLocaleString()}
          </p>
        </InsightBlock>

        <InsightBlock label={t('wardrobe')} tone="neutral">
          <div className="space-y-1 text-[0.65rem] leading-snug sm:text-xs">
            <p>
              <span className="text-muted-foreground">{t('outfitLine')}</span>{' '}
              <span className="font-semibold tabular-nums text-foreground">{outfitLen}</span>
              <span className="text-muted-foreground"> · {t('store')} </span>
              <span className="font-semibold tabular-nums text-blue-900/90 dark:text-blue-300/90">
                {storeOutfitLen}
              </span>
            </p>
            <p>
              <span className="text-muted-foreground">{t('mountLine')}</span>{' '}
              <span className="font-semibold tabular-nums text-foreground">{mountLen}</span>
              <span className="text-muted-foreground"> · {t('store')} </span>
              <span className="font-semibold tabular-nums text-blue-900/90 dark:text-blue-300/90">
                {storeMountLen}
              </span>
            </p>
            <p>
              <span className="text-muted-foreground">{t('storeLines')}</span>{' '}
              <span className="font-semibold tabular-nums text-blue-900 dark:text-blue-300">
                {storeLineLen}
              </span>
            </p>
          </div>
        </InsightBlock>
      </div>
    </div>
  )
}
