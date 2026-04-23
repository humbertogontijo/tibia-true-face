'use client'

import { useMemo } from 'react'
import { useTranslations } from 'next-intl'
import { lookTypeIdSexFromWikiOutfits } from '@tibiagram/shared'
import type { PublicWikiCatalog } from '@tibiagram/tibia-wiki'
import type { BazaarOutfitEntry, PublicCharacter } from '@/lib/characterProfileTypes'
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
import { useMergedPopulationPctGetter } from '@/components/domain-rarity-population-provider'
import { useTibiaWikiCatalog } from '@/components/tibia-wiki-catalog-provider'
import {
  bazaarOutfitAddonLevel,
  characterTradeMountGifUrl,
  displayOutfitLabel,
  outfitImageUrl,
} from '@/lib/outfitLookTypes'
import { bazaarRaritySlotClass, bazaarRarityTextClass } from '@/lib/bazaarRarityStyle'
import { cn } from '@/lib/utils'

const BAZAAR_SPRITE_PX = 36

function numericLookTypeForSprites(lookTypeId: string): number | null {
  const n = Number(lookTypeId.trim())
  return Number.isFinite(n) && n > 0 ? n : null
}

function mountTitleFromCatalog(mountId: string, catalog: PublicWikiCatalog | null): string {
  const sid = mountId.trim()
  const row = catalog?.mounts.find((m) => m.mount_id === sid)
  return row?.name ?? `Mount ${sid}`
}

function outfitRarityKey(entry: BazaarOutfitEntry): string {
  return `${entry.lookTypeId}:${entry.type}`
}

function BazaarOutfitSprite({
  entry,
  populationPct,
}: {
  entry: BazaarOutfitEntry
  populationPct?: number | null
}) {
  const addons = bazaarOutfitAddonLevel(entry.type)
  const lookNum = numericLookTypeForSprites(entry.lookTypeId)
  const title = displayOutfitLabel(lookNum, entry.lookTypeId)
  return (
    <div title={title}>
      <VisualSlot
        className={cn(
          'flex h-[3.25rem] w-[3.25rem] shrink-0 flex-col items-center justify-center p-0.5',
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
          <span className="max-w-[5.5rem] px-0.5 text-center text-[0.65rem] leading-snug text-muted-foreground line-clamp-3">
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
  populationPct?: number | null
}) {
  return (
    <div title={title}>
      <VisualSlot
        className={cn(
          'flex h-[3.25rem] w-[3.25rem] shrink-0 items-center justify-center p-0.5',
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
        <dt className="text-xs font-medium text-muted-foreground">{t('worldTransfer')}</dt>
        <dd>{c.transfer ? t('available') : t('notAvailable')}</dd>
      </div>
      <div>
        <dt className="text-xs font-medium text-muted-foreground">{t('charmPointsTotal')}</dt>
        <dd className="tabular-nums">{c.charmPointsTotal ?? '—'}</dd>
      </div>
      <div>
        <dt className="text-xs font-medium text-muted-foreground">{t('animusMasteries')}</dt>
        <dd className="min-w-0 pt-0.5">
          <CharacterAnimusMasteriesDisplay value={c.animusMasteries} />
        </dd>
      </div>
      <div>
        <dt className="text-xs font-medium text-muted-foreground">{t('weeklyTask')}</dt>
        <dd>{c.huntingSlot ? t('yes') : t('no')}</dd>
      </div>
      <div>
        <dt className="text-xs font-medium text-muted-foreground">{t('permanentPrey')}</dt>
        <dd>{c.preySlot ? t('yes') : t('no')}</dd>
      </div>
      <div>
        <dt className="text-xs font-medium text-muted-foreground">{t('charmExpansion')}</dt>
        <dd>{c.charmExpansion ? t('yes') : t('no')}</dd>
      </div>
      <div>
        <dt className="text-xs font-medium text-muted-foreground">{t('hirelings')}</dt>
        <dd className="tabular-nums">
          {t('hirelingsJobsOutfits', {
            count: c.hirelingCount ?? 0,
            jobs: c.hirelingJobs ?? 0,
            outfits: c.hirelingOutfits ?? 0,
          })}
        </dd>
      </div>
      <div>
        <dt className="text-xs font-medium text-muted-foreground">{t('gems')}</dt>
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
  const rp = c.rarityPopulationPcts
  const lookTypeSex = useMemo(
    () => lookTypeIdSexFromWikiOutfits(catalog?.outfits ?? []),
    [catalog?.outfits],
  )
  const outfitRarityMetric = (lookTypeId: string) =>
    lookTypeSex.get(lookTypeId.trim()) === 'female' ? 'outfit_female' : 'outfit_male'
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
          <p className="mb-1 text-xs font-medium text-muted-foreground">{t('greaterGems')}</p>
          <ul className="max-h-32 list-inside list-disc overflow-y-auto text-xs text-muted-foreground">
            {greaterGems.map((g) => (
              <li key={g}>{g}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {imbuements.length > 0 ? (
        <div>
          <p className="mb-1 text-xs font-medium text-muted-foreground">{t('imbuements')}</p>
          <p className="text-xs leading-relaxed text-muted-foreground">{imbuements.join(', ')}</p>
        </div>
      ) : null}

      {quests.length > 0 ? (
        <div>
          <p className="mb-1 text-xs font-medium text-muted-foreground">{t('questsFlags')}</p>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {quests.map((q, i) => (
              <span key={`${q}-${i}`}>
                {i > 0 ? <span className="text-muted-foreground/55">, </span> : null}
                <span
                  className={cn(
                    bazaarRarityTextClass(
                      mergePopulationPct('quest', q, rp?.quest?.[q]),
                    ),
                  )}
                >
                  {q}
                </span>
              </span>
            ))}
          </p>
        </div>
      ) : null}

      {storeItems.length > 0 ? (
        <div className="w-full overflow-x-auto rounded-md border border-border/80">
          <Table>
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
      ) : null}

      {outfits.length > 0 ? (
        <div className="space-y-2">
          <p className="text-xs font-semibold text-foreground">{t('unlockedOutfitsHeading')}</p>
          <div className="flex flex-wrap gap-2">
            {outfits.map((entry, i) => {
              const om = outfitRarityMetric(entry.lookTypeId)
              const ok = outfitRarityKey(entry)
              const primary =
                om === 'outfit_male' ? rp?.outfit_male?.[ok] : rp?.outfit_female?.[ok]
              return (
                <BazaarOutfitSprite
                  key={`o-${entry.lookTypeId}-${entry.type}-${i}`}
                  entry={entry}
                  populationPct={mergePopulationPct(om, ok, primary)}
                />
              )
            })}
          </div>
        </div>
      ) : null}

      {storeOutfits.length > 0 ? (
        <div className="space-y-2">
          <p className="text-xs font-semibold text-foreground">
            {t('storeOutfitsHeading', { count: storeOutfits.length })}
          </p>
          <div className="flex flex-wrap gap-2">
            {storeOutfits.map((entry, i) => {
              const om = outfitRarityMetric(entry.lookTypeId)
              const ok = outfitRarityKey(entry)
              const primary =
                om === 'outfit_male' ? rp?.outfit_male?.[ok] : rp?.outfit_female?.[ok]
              return (
                <BazaarOutfitSprite
                  key={`so-${entry.lookTypeId}-${entry.type}-${i}`}
                  entry={entry}
                  populationPct={mergePopulationPct(om, ok, primary)}
                />
              )
            })}
          </div>
        </div>
      ) : null}

      {mounts.length > 0 ? (
        <div className="space-y-2">
          <p className="text-xs font-semibold text-foreground">{t('unlockedMountsHeading')}</p>
          <div className="flex flex-wrap gap-2">
            {mounts.map((mid, i) => (
              <BazaarMountSprite
                key={`m-${mid}-${i}`}
                mountId={mid}
                title={mountTitleFromCatalog(mid, catalog)}
                populationPct={mergePopulationPct('mount', mid, rp?.mount?.[mid])}
              />
            ))}
          </div>
        </div>
      ) : null}

      {storeMounts.length > 0 ? (
        <div className="space-y-2">
          <p className="text-xs font-semibold text-foreground">
            {t('storeMountsHeading', { count: storeMounts.length })}
          </p>
          <div className="flex flex-wrap gap-2">
            {storeMounts.map((mid, i) => (
              <BazaarMountSprite
                key={`sm-${mid}-${i}`}
                mountId={mid}
                title={mountTitleFromCatalog(mid, catalog)}
                populationPct={mergePopulationPct('mount', mid, rp?.mount?.[mid])}
              />
            ))}
          </div>
        </div>
      ) : null}

      <div className="grid gap-2 text-xs text-muted-foreground sm:grid-cols-2">
        <p>
          <span className="font-medium text-foreground">{t('outfits')} </span>
          {t('regularFromStore', { regular: outfits.length, fromStore: storeOutfits.length })}
        </p>
        <p>
          <span className="font-medium text-foreground">{t('mounts')} </span>
          {t('regularFromStore', { regular: mounts.length, fromStore: storeMounts.length })}
        </p>
        <p>
          <span className="font-medium text-foreground">{t('auctionIcons')} </span>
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
    <div className="space-y-2 border-t border-border/60 pt-2 text-xs text-muted-foreground">
      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {t('servicesStoreEyebrow')}
      </p>
      <p>
        {t('bazaarCompactLine', {
          transfer: c.transfer ? t('transferShortYes') : t('transferShortNo'),
          charms: c.charmPointsTotal ?? 0,
          hirelings: c.hirelingCount ?? 0,
          gems: gl + gr + gg,
          items: items.length,
          storeQty: storeLines,
        })}
      </p>
    </div>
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
