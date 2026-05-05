'use client'

import { useMemo } from 'react'
import { useTranslations } from 'next-intl'
import type { PublicWikiCatalog } from '@tibia-true-face/tibia-wiki'
import { lookTypeIdSexFromWikiOutfits, type RarityCatalogMetric } from '@tibia-true-face/shared'
import type { BazaarOutfitEntry, PublicCharacter } from '@/lib/characterProfileTypes'
import { useMergedPopulationPctGetter } from '@/components/domain-rarity-population-provider'
import { Card, CardContent } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { CharacterAnimusMasteriesDisplay } from '@/components/character-stat-displays'
import { VisualSlot } from '@/components/visual-slot'
import { useTibiaWikiCatalog } from '@/components/tibia-wiki-catalog-provider'
import {
  bazaarOutfitAddonLevel,
  characterTradeMountGifUrl,
  displayOutfitLabel,
  outfitImageUrl,
} from '@/lib/outfitLookTypes'
import { bazaarRaritySlotClass } from '@/lib/bazaarRarityStyle'
import { cn } from '@/lib/utils'

const BAZAAR_SPRITE_PX = 64

function mergedMetricPopulationPct(
  mergePopulationPct: ReturnType<typeof useMergedPopulationPctGetter>,
  metric: RarityCatalogMetric,
  key: string,
  primary: number | null | undefined,
): number {
  return mergePopulationPct(metric, key, primary) ?? 0
}

function bazaarOutfitEntryPopulationPct(
  entry: BazaarOutfitEntry,
  rarity: PublicCharacter['rarityPopulationPcts'],
  mergePopulationPct: ReturnType<typeof useMergedPopulationPctGetter>,
  idSex: ReturnType<typeof lookTypeIdSexFromWikiOutfits>,
): number {
  const k = `${entry.lookTypeId.trim()}:${entry.type}`
  const lookId = entry.lookTypeId.trim()
  const sex = idSex.get(lookId)
  if (sex === 'male') {
    return mergedMetricPopulationPct(
      mergePopulationPct,
      'outfit_male',
      k,
      rarity?.outfit_male?.[k],
    )
  }
  if (sex === 'female') {
    return mergedMetricPopulationPct(
      mergePopulationPct,
      'outfit_female',
      k,
      rarity?.outfit_female?.[k],
    )
  }
  if (sex === 'both') {
    return Math.max(
      mergedMetricPopulationPct(
        mergePopulationPct,
        'outfit_male',
        k,
        rarity?.outfit_male?.[k],
      ),
      mergedMetricPopulationPct(
        mergePopulationPct,
        'outfit_female',
        k,
        rarity?.outfit_female?.[k],
      ),
    )
  }
  return Math.max(
    mergedMetricPopulationPct(
      mergePopulationPct,
      'outfit_male',
      k,
      rarity?.outfit_male?.[k],
    ),
    mergedMetricPopulationPct(
      mergePopulationPct,
      'outfit_female',
      k,
      rarity?.outfit_female?.[k],
    ),
  )
}

function numericLookTypeForSprites(lookTypeId: string): number | null {
  const n = Number(lookTypeId.trim())
  return Number.isFinite(n) && n > 0 ? n : null
}

function mountTitleFromCatalog(mountId: string, catalog: PublicWikiCatalog | null): string {
  const sid = mountId.trim()
  const row = catalog?.mounts.find((m) => m.mount_id === sid)
  return row?.name ?? `Mount ${sid}`
}

function BazaarOutfitSprite({
  entry,
  populationPct,
}: {
  entry: BazaarOutfitEntry
  /** Omit or `null` for no rarity ring (e.g. store outfits). */
  populationPct?: number | null
}) {
  const addons = bazaarOutfitAddonLevel(entry.type)
  const lookNum = numericLookTypeForSprites(entry.lookTypeId)
  const title = displayOutfitLabel(lookNum, entry.lookTypeId)
  return (
    <div title={title}>
      <VisualSlot
        className={cn(
          'flex h-16 w-16 shrink-0 flex-col items-center justify-center p-0.5',
          bazaarRaritySlotClass(populationPct),
        )}
      >
        {lookNum != null ? (
          // eslint-disable-next-line @next/next/no-img-element -- remote Tibia GIF
          <img
            src={outfitImageUrl(lookNum, addons)}
            alt=""
            width={BAZAAR_SPRITE_PX}
            height={BAZAAR_SPRITE_PX}
            className="max-h-full max-w-full object-contain object-bottom [image-rendering:pixelated]"
            loading="lazy"
            decoding="async"
          />
        ) : (
          <span className="max-w-full px-0.5 text-center text-[0.65rem] leading-snug line-clamp-3">
            {entry.lookTypeId}
          </span>
        )}
      </VisualSlot>
    </div>
  )
}

function BazaarMountSprite({
  mountId,
  title,
  populationPct,
}: {
  mountId: string
  title: string
  /** Omit or `null` for no rarity ring (e.g. store mounts). */
  populationPct?: number | null
}) {
  return (
    <div title={title}>
      <VisualSlot
        className={cn(
          'flex h-16 w-16 shrink-0 items-center justify-center p-0.5',
          bazaarRaritySlotClass(populationPct),
        )}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- remote Tibia GIF */}
        <img
          src={characterTradeMountGifUrl(mountId)}
          alt=""
          width={BAZAAR_SPRITE_PX}
          height={BAZAAR_SPRITE_PX}
          className="max-h-full max-w-full object-contain object-bottom [image-rendering:pixelated]"
          loading="lazy"
          decoding="async"
        />
      </VisualSlot>
    </div>
  )
}

/** True when we have Tibia Bazaar listing–derived fields merged onto this character row. */
export function hasCharacterListingExtras(c: PublicCharacter): boolean {
  return c.profileAuctionEnd != null
}

/** Charm / hireling / transfer / slots / gems — as shown on the character listing. */
export function CharacterListingServicesContent({ c }: { c: PublicCharacter }) {
  const t = useTranslations('snapshot')
  const gl = c.gemLesser ?? 0
  const gr = c.gemRegular ?? 0
  const gg = c.gemGreater ?? 0

  return (
    <dl className="grid gap-2 text-sm sm:grid-cols-2">
      <div>
        <dt className="text-xs">{t('worldTransfer')}</dt>
        <dd>
          {c.transfer === true
            ? t('available')
            : c.transfer === false
              ? t('notAvailable')
              : '—'}
        </dd>
      </div>
      <div>
        <dt className="text-xs">{t('charmPointsTotal')}</dt>
        <dd className="tabular-nums">{c.charmPointsTotal ?? '—'}</dd>
      </div>
      <div>
        <dt className="text-xs">{t('animusMasteries')}</dt>
        <dd className="min-w-0 pt-0.5">
          <CharacterAnimusMasteriesDisplay value={c.animusMasteries} />
        </dd>
      </div>
      <div>
        <dt className="text-xs">{t('weeklyTask')}</dt>
        <dd>{c.huntingSlot ? t('yes') : t('no')}</dd>
      </div>
      <div>
        <dt className="text-xs">{t('permanentPrey')}</dt>
        <dd>{c.preySlot ? t('yes') : t('no')}</dd>
      </div>
      <div>
        <dt className="text-xs">{t('charmExpansion')}</dt>
        <dd>{c.charmExpansion ? t('yes') : t('no')}</dd>
      </div>
      <div>
        <dt className="text-xs">{t('hirelings')}</dt>
        <dd className="tabular-nums">
          {t('hirelingsJobsOutfits', {
            count: c.hirelingCount ?? 0,
            jobs: c.hirelingJobs ?? 0,
            outfits: c.hirelingOutfits ?? 0,
          })}
        </dd>
      </div>
      <div>
        <dt className="text-xs">{t('gems')}</dt>
        <dd className="tabular-nums">{t('gemsBreakdown', { lesser: gl, regular: gr, greater: gg })}</dd>
      </div>
    </dl>
  )
}

/** Store cart, revealed lists, and outfit/mount tallies from the same listing scrape. */
export function CharacterListingStoreExtrasContent({ c }: { c: PublicCharacter }) {
  const t = useTranslations('snapshot')
  const catalog = useTibiaWikiCatalog()
  const mergePopulationPct = useMergedPopulationPctGetter()
  const idSex = useMemo(
    () => lookTypeIdSexFromWikiOutfits(catalog?.outfits ?? []),
    [catalog?.outfits],
  )
  const rarity = c.rarityPopulationPcts
  const storeItems = c.storeItems ?? []
  const greaterGems = c.greaterGems ?? []
  const imbuements = c.imbuements ?? []
  const quests = c.quests ?? []
  const items = c.items ?? []
  const outfits = c.outfits ?? []
  const storeOutfits = c.storeOutfits ?? []
  const mounts = c.mounts ?? []
  const storeMounts = c.storeMounts ?? []

  return (
    <div className="space-y-4 text-sm">
      {greaterGems.length > 0 ? (
        <div>
          <p className="mb-1 text-xs">{t('greaterGems')}</p>
          <ul className="max-h-32 list-inside list-disc overflow-y-auto text-xs">
            {greaterGems.map((g) => (
              <li key={g}>{g}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {imbuements.length > 0 ? (
        <div>
          <p className="mb-1 text-xs">{t('imbuements')}</p>
          <p className="text-xs leading-relaxed">{imbuements.join(', ')}</p>
        </div>
      ) : null}

      {quests.length > 0 ? (
        <div>
          <p className="mb-1 text-xs">{t('questsFlags')}</p>
          <p className="text-xs leading-relaxed">
            {quests.map((q, i) => (
              <span key={`${q}-${i}`}>
                {i > 0 ? <span>, </span> : null}
                <span>{q}</span>
              </span>
            ))}
          </p>
        </div>
      ) : null}

      {storeItems.length > 0 ? (
        <Card className="w-full gap-0 py-0 sm:gap-0 sm:py-0">
          <CardContent className="w-full overflow-x-auto p-0 font-sans text-sm antialiased">
            <div className="min-w-0">
              <Table className="w-full">
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('storeItem')}</TableHead>
                    <TableHead className="w-20 text-right">{t('qty')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {storeItems.map((row, i) => (
                    <TableRow key={`${row.name}-${i}`}>
                      <TableCell className="text-sm">{row.name}</TableCell>
                      <TableCell className="text-right font-mono text-xs tabular-nums">
                        {row.amount}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {outfits.length > 0 ? (
        <div className="space-y-2">
          <p className="text-xs">{t('unlockedOutfitsHeading')}</p>
          <div className="flex flex-wrap gap-2">
            {outfits.map((entry, i) => (
              <BazaarOutfitSprite
                key={`o-${entry.lookTypeId}-${entry.type}-${i}`}
                entry={entry}
                populationPct={bazaarOutfitEntryPopulationPct(
                  entry,
                  rarity,
                  mergePopulationPct,
                  idSex,
                )}
              />
            ))}
          </div>
        </div>
      ) : null}

      {storeOutfits.length > 0 ? (
        <div className="space-y-2">
          <p className="text-xs">
            {t('storeOutfitsHeading', { count: storeOutfits.length })}
          </p>
          <div className="flex flex-wrap gap-2">
            {storeOutfits.map((entry, i) => (
              <BazaarOutfitSprite
                key={`so-${entry.lookTypeId}-${entry.type}-${i}`}
                entry={entry}
              />
            ))}
          </div>
        </div>
      ) : null}

      {mounts.length > 0 ? (
        <div className="space-y-2">
          <p className="text-xs">{t('unlockedMountsHeading')}</p>
          <div className="flex flex-wrap gap-2">
            {mounts.map((mid, i) => {
              const mk = mid.trim()
              return (
                <BazaarMountSprite
                  key={`m-${mid}-${i}`}
                  mountId={mid}
                  title={mountTitleFromCatalog(mid, catalog)}
                  populationPct={mergedMetricPopulationPct(
                    mergePopulationPct,
                    'mount',
                    mk,
                    rarity?.mount?.[mk],
                  )}
                />
              )
            })}
          </div>
        </div>
      ) : null}

      {storeMounts.length > 0 ? (
        <div className="space-y-2">
          <p className="text-xs">
            {t('storeMountsHeading', { count: storeMounts.length })}
          </p>
          <div className="flex flex-wrap gap-2">
            {storeMounts.map((mid, i) => (
              <BazaarMountSprite
                key={`sm-${mid}-${i}`}
                mountId={mid}
                title={mountTitleFromCatalog(mid, catalog)}
              />
            ))}
          </div>
        </div>
      ) : null}

      <div className="grid gap-2 text-xs sm:grid-cols-2">
        <p>
          <span>{t('outfits')} </span>
          {t('regularFromStore', { regular: outfits.length, fromStore: storeOutfits.length })}
        </p>
        <p>
          <span>{t('mounts')} </span>
          {t('regularFromStore', { regular: mounts.length, fromStore: storeMounts.length })}
        </p>
        <p>
          <span>{t('auctionIcons')} </span>
          {items.length}
        </p>
      </div>
    </div>
  )
}

function CharacterBazaarCompact({ c }: { c: PublicCharacter }) {
  const t = useTranslations('snapshot')
  const storeLines = (c.storeItems ?? []).reduce((n, x) => n + x.amount, 0)
  const gl = c.gemLesser ?? 0
  const gr = c.gemRegular ?? 0
  const gg = c.gemGreater ?? 0
  const items = c.items ?? []
  return (
    <Card className="w-full gap-0 py-0 sm:gap-0 sm:py-0">
      <CardContent className="space-y-2 pt-2 font-sans text-xs">
        <p className="text-xs">{t('servicesStoreEyebrow')}</p>
        <p>
          {t('bazaarCompactLine', {
            transfer:
              c.transfer === true
                ? t('transferShortYes')
                : c.transfer === false
                  ? t('transferShortNo')
                  : '—',
            charms: c.charmPointsTotal ?? 0,
            hirelings: c.hirelingCount ?? 0,
            gems: gl + gr + gg,
            items: items.length,
            storeQty: storeLines,
          })}
        </p>
      </CardContent>
    </Card>
  )
}

/**
 * Compact summary for modals / dense previews.
 * Full profile uses {@link CharacterListingServicesContent} and {@link CharacterListingStoreExtrasContent} under their own headings.
 */
export function CharacterBazaarSnapshotSection({
  character,
  className,
}: {
  character: PublicCharacter
  className?: string
}) {
  if (!hasCharacterListingExtras(character)) return null
  return (
    <div className={cn(className)}>
      <CharacterBazaarCompact c={character} />
    </div>
  )
}
