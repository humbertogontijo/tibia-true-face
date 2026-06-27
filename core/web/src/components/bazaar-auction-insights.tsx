'use client'

import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Check, X } from 'lucide-react'
import { useTranslations } from 'next-intl'
import type {
  BazaarAuctionListCharacter,
  PublicCharacter,
} from '@/lib/characterProfileTypes'
import { fetchWikiItemUpgradeClassById } from '@/lib/wiki-item-picks-api'
import { characterTradeObjectGifUrl } from '@/lib/outfitLookTypes'
import { bazaarItemUpgradeClassSlotClass } from '@/lib/bazaarRarityStyle'
import { Card, CardContent } from '@/components/ui/card'
import { VisualSlot } from '@/components/visual-slot'
import { cn } from '@/lib/utils'

const FEATURED_ITEM_SLOTS = 4

function featuredItemsForDisplay(
  c: PublicCharacter | BazaarAuctionListCharacter,
): string[] {
  const raw =
    'featuredItems' in c
      ? (c.featuredItems ?? [])
      : ((c as PublicCharacter).featuredItems ?? [])
  return raw
    .filter((s) => typeof s === 'string' && s.trim() !== '')
    .slice(0, FEATURED_ITEM_SLOTS)
}

function BoolChip({ label, on }: { label: string; on: boolean }) {
  return (
    <span className="inline-flex items-center gap-0.5 px-1 py-px text-[0.6rem] sm:px-1.5 sm:py-0.5 sm:text-[0.65rem]">
      {on ? (
        <Check className="h-2 w-2 shrink-0 sm:h-2.5 sm:w-2.5" aria-hidden />
      ) : (
        <X className="h-2 w-2 shrink-0 sm:h-2.5 sm:w-2.5" aria-hidden />
      )}
      {label}
    </span>
  )
}

function InsightBlock({
  label,
  span = 'half',
  className,
  children,
}: {
  label: string
  /** `full` spans both columns on sm+ (odd grid row or wardrobe strip). */
  span?: 'half' | 'full'
  className?: string
  children: ReactNode
}) {
  return (
    <Card
      className={cn(
        'min-w-0 gap-0 py-0 sm:gap-0 sm:py-0',
        span === 'full' && 'sm:col-span-2',
        className,
      )}
    >
      <CardContent className="px-2 py-1.5 max-sm:px-1.5 max-sm:py-1 sm:px-2 sm:py-1.5">
        <p className="text-[0.62rem] leading-none sm:text-[0.65rem]">{label}</p>
        <div className="mt-0.5 min-h-0 space-y-0.5 sm:mt-0.5">{children}</div>
      </CardContent>
    </Card>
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
  const ids = useMemo(() => featuredItemsForDisplay(character), [character])
  const [upgradeClassByClientId, setUpgradeClassByClientId] = useState(
    () => new Map<string, number | null>(),
  )

  useEffect(() => {
    const wanted = ids.filter((id) => id.trim() !== '')
    if (wanted.length === 0) {
      setUpgradeClassByClientId(new Map())
      return
    }
    let cancelled = false
    fetchWikiItemUpgradeClassById(wanted)
      .then((bySlug) => {
        if (cancelled) return
        setUpgradeClassByClientId(new Map(Object.entries(bySlug)))
      })
      .catch(() => {
        if (!cancelled) setUpgradeClassByClientId(new Map())
      })
    return () => {
      cancelled = true
    }
  }, [ids])

  if (!hasBazaarListExtras(character)) return null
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
              ? bazaarItemUpgradeClassSlotClass(upgradeClassByClientId.get(id) ?? null)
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
        <InsightBlock label={t('hirelings')}>
          <p className="text-[0.65rem] leading-snug sm:text-xs">
            <span className="tabular-nums">{hireC}</span>
            <span> · </span>
            <span>{t('jobs')} </span>
            <span className="tabular-nums">{hireJ}</span>
            <span> · </span>
            <span>{t('outfits')} </span>
            <span className="tabular-nums">{hireO}</span>
          </p>
        </InsightBlock>

        <InsightBlock label={t('expansions')}>
          <div className="flex flex-wrap gap-0.5 sm:gap-1">
            <BoolChip label={t('weeklyTask')} on={hunt} />
            <BoolChip label={t('preySlot')} on={prey} />
            <BoolChip label={t('charmExpansion')} on={charmExp} />
          </div>
        </InsightBlock>

        <InsightBlock label={t('imbuements')}>
          <p className="text-sm tabular-nums leading-none sm:text-base">
            {imbuements.length.toLocaleString()}
          </p>
        </InsightBlock>

        <InsightBlock label={t('wardrobe')}>
          <div className="space-y-1 text-[0.65rem] leading-snug sm:text-xs">
            <p>
              <span>{t('outfitLine')}</span>{' '}
              <span className="tabular-nums">{outfitLen}</span>
              <span> · {t('store')} </span>
              <span className="tabular-nums">{storeOutfitLen}</span>
            </p>
            <p>
              <span>{t('mountLine')}</span>{' '}
              <span className="tabular-nums">{mountLen}</span>
              <span> · {t('store')} </span>
              <span className="tabular-nums">{storeMountLen}</span>
            </p>
            <p>
              <span>{t('storeLines')}</span>{' '}
              <span className="tabular-nums">{storeLineLen}</span>
            </p>
          </div>
        </InsightBlock>
      </div>
    </div>
  )
}
