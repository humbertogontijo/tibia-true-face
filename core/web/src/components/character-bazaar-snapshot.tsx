'use client'

import { useEffect, useMemo, useState } from 'react'
import { useTranslations } from 'next-intl'
import type { PublicWikiCatalog } from '@tibia-true-face/tibia-wiki'
import {
  bazaarTradeItemKey,
  normalizeBazaarItemRows,
  sortBazaarItemRows,
  type OutfitCatalogEntry,
  type RarityCatalogMetric,
} from '@tibia-true-face/shared'
import {
  buildWikiQuestEntryByAuctionKeyMap,
  resolveQuestCatalogEntryForAuctionKey,
} from '@tibia-true-face/shared/catalog/questCatalogLookup'
import type {
  BazaarItemRow,
  BazaarOutfitEntry,
  BazaarStoreItemRow,
  PublicCharacter,
} from '@/lib/characterProfileTypes'
import { bazaarOutfitListingPopulationPct } from '@/lib/bazaarOutfitListingRarity'
import { useMergedPopulationPctGetter } from '@/components/domain-rarity-population-provider'
import { BazaarItemAmountBadge } from '@/components/bazaar-item-amount-badge'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { CharacterAnimusMasteriesDisplay } from '@/components/character-stat-displays'
import { VisualSlot } from '@/components/visual-slot'
import { OutfitAddonIndicators } from '@/components/outfit-addon-indicators'
import { Table, TableBody, TableCell, TableRow } from '@/components/ui/table'
import { useTibiaWikiCatalog } from '@/components/tibia-wiki-catalog-provider'
import {
  bazaarOutfitAddonLevel,
  characterTradeMountGifUrl,
  characterTradeObjectGifUrl,
  displayOutfitLabel,
  outfitImageUrl,
} from '@/lib/outfitLookTypes'
import { bazaarItemUpgradeClassSlotClass, bazaarRaritySlotClass, bazaarRarityTableRowClass, bazaarRarityTextClass } from '@/lib/bazaarRarityStyle'
import {
  fetchWikiItemPicks,
  fetchWikiItemUpgradeClassById,
} from '@/lib/wiki-item-picks-api'
import { compareOrdinal } from '@/lib/ordinalStringCompare'
import { cn } from '@/lib/utils'

const BAZAAR_SPRITE_PX = 64
/** Tibia Item Summary page size on character bazaar listings. */
const BAZAAR_ITEMS_BATCH_SIZE = 76
/** Tibia outfit / mount summary page size on character bazaar listings. */
const BAZAAR_OUTFITS_BATCH_SIZE = 30
const BAZAAR_MOUNTS_BATCH_SIZE = 30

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
  wikiOutfits: readonly OutfitCatalogEntry[],
  sex: string | null,
): number {
  return bazaarOutfitListingPopulationPct(
    entry.lookTypeId,
    entry.type,
    rarity,
    mergePopulationPct,
    wikiOutfits,
    sex,
  )
}

function numericLookTypeForSprites(lookTypeId: string): number | null {
  const n = Number(lookTypeId.trim())
  return Number.isFinite(n) && n > 0 ? n : null
}

function mountTitleFromCatalog(mountId: string, catalog: PublicWikiCatalog | null): string {
  const sid = mountId.trim()
  const row = catalog?.mounts.find((m) => m.mount_client_ids.includes(sid))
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
    <div title={title} className="w-16 shrink-0">
      <VisualSlot
        className={cn(
          'flex w-16 shrink-0 flex-col items-stretch gap-0.5 p-0.5',
          bazaarRaritySlotClass(populationPct),
        )}
      >
        <div className="flex h-16 shrink-0 items-end justify-center">
          {lookNum != null ? (
            // eslint-disable-next-line @next/next/no-img-element -- remote Tibia GIF
            <img
              src={outfitImageUrl(lookNum, addons)}
              alt=""
              width={BAZAAR_SPRITE_PX}
              height={BAZAAR_SPRITE_PX}
              className="h-16 w-16 object-contain object-bottom [image-rendering:pixelated]"
              loading="lazy"
              decoding="async"
            />
          ) : (
            <span className="flex h-16 w-full items-center justify-center px-0.5 text-center text-[0.65rem] leading-snug line-clamp-3">
              {entry.lookTypeId}
            </span>
          )}
        </div>
        <OutfitAddonIndicators addons={addons} />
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

function BazaarItemSprite({
  itemId,
  title,
  upgradeClass,
  amount = 1,
}: {
  itemId: string
  title: string
  upgradeClass?: number | null
  amount?: number
}) {
  const stackLabel = amount > 1 ? `${title} × ${amount}` : title
  return (
    <div title={stackLabel} className="h-16 w-16 shrink-0">
      <VisualSlot
        className={cn(
          'h-full w-full p-0.5',
          bazaarItemUpgradeClassSlotClass(upgradeClass ?? null),
        )}
      >
        <div className="flex h-full w-full items-center justify-center">
          {/* eslint-disable-next-line @next/next/no-img-element -- remote Tibia GIF */}
          <img
            src={characterTradeObjectGifUrl(itemId)}
            alt=""
            width={BAZAAR_SPRITE_PX}
            height={BAZAAR_SPRITE_PX}
            className="max-h-full max-w-full object-contain [image-rendering:pixelated]"
            loading="lazy"
            decoding="async"
          />
        </div>
        <BazaarItemAmountBadge amount={amount} />
      </VisualSlot>
    </div>
  )
}

function formatImbuementLabel(raw: string): string {
  return raw
    .trim()
    .split(/\s+/)
    .map((w) => (w ? w.slice(0, 1).toUpperCase() + w.slice(1) : w))
    .join(' ')
}

type ListingNameRow = { id: string; name: string }

function useListingImbuementRows(c: PublicCharacter): ListingNameRow[] {
  return useMemo(
    () =>
      [...(c.imbuements ?? [])]
        .map((raw) => ({ id: raw, name: formatImbuementLabel(raw) }))
        .sort((a, b) => compareOrdinal(a.name, b.name)),
    [c.imbuements],
  )
}

function useListingQuestRows(c: PublicCharacter, catalog: PublicWikiCatalog | null): ListingNameRow[] {
  const questAuctionMap = useMemo(
    () => buildWikiQuestEntryByAuctionKeyMap(catalog),
    [catalog],
  )
  return useMemo(
    () =>
      [...(c.quests ?? [])]
        .map((slug) => ({
          id: slug,
          name:
            resolveQuestCatalogEntryForAuctionKey(catalog, slug, questAuctionMap)?.name ??
            slug.replace(/_/g, ' '),
        }))
        .sort((a, b) => compareOrdinal(a.name, b.name)),
    [c.quests, catalog, questAuctionMap],
  )
}

function ListingSingleColumnTable({
  rows,
  className,
  rowClassName,
  cellClassName,
}: {
  rows: ListingNameRow[]
  className?: string
  rowClassName?: (row: ListingNameRow) => string | undefined
  cellClassName?: (row: ListingNameRow) => string | undefined
}) {
  if (rows.length === 0) return null
  return (
    <div className={cn('w-full overflow-x-auto font-sans text-sm antialiased', className)}>
      <Table className="w-full">
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.id} className={rowClassName?.(row)}>
              <TableCell className={cn('text-sm', cellClassName?.(row))}>{row.name}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

/** Powerful imbuements from the Tibia listing — headerless single-column table. */
export function CharacterListingImbuementsTable({
  character,
  scrollClassName,
}: {
  character: PublicCharacter
  scrollClassName?: string
}) {
  const rows = useListingImbuementRows(character)
  return <ListingSingleColumnTable rows={rows} className={scrollClassName} />
}

/** Completed quest lines from the Tibia listing — headerless single-column table. */
export function CharacterListingQuestsTable({
  character,
  scrollClassName,
}: {
  character: PublicCharacter
  scrollClassName?: string
}) {
  const catalog = useTibiaWikiCatalog()
  const mergePopulationPct = useMergedPopulationPctGetter()
  const rarity = character.rarityPopulationPcts
  const rows = useListingQuestRows(character, catalog)
  return (
    <ListingSingleColumnTable
      rows={rows}
      className={scrollClassName}
      rowClassName={(row) => {
        const pct = mergePopulationPct('quest', row.id, rarity?.quest?.[row.id]) ?? 0
        return bazaarRarityTableRowClass(pct)
      }}
      cellClassName={(row) => {
        const pct = mergePopulationPct('quest', row.id, rarity?.quest?.[row.id]) ?? 0
        return bazaarRarityTextClass(pct)
      }}
    />
  )
}

function useWikiTradeItemMetadata(itemKeys: readonly string[]) {
  const ids = useMemo(
    () => [...new Set(itemKeys.map((id) => id.trim()).filter(Boolean))],
    [itemKeys],
  )
  const [upgradeClassById, setUpgradeClassById] = useState(
    () => new Map<string, number | null>(),
  )
  const [nameById, setNameById] = useState(() => new Map<string, string>())

  useEffect(() => {
    if (ids.length === 0) {
      setUpgradeClassById(new Map())
      setNameById(new Map())
      return
    }
    let cancelled = false
    Promise.all([
      fetchWikiItemUpgradeClassById(ids),
      fetchWikiItemPicks({ ids, limit: ids.length }),
    ])
      .then(([byId, picks]) => {
        if (cancelled) return
        setUpgradeClassById(new Map(Object.entries(byId)))
        setNameById(new Map(picks.items.map((row) => [row.id, row.name])))
      })
      .catch(() => {
        if (!cancelled) {
          setUpgradeClassById(new Map())
          setNameById(new Map())
        }
      })
    return () => {
      cancelled = true
    }
  }, [ids])

  return { nameById, upgradeClassById }
}

function useBatchPage(total: number, pageSize: number) {
  const [page, setPage] = useState(1)
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const safePage = Math.min(Math.max(1, page), totalPages)

  useEffect(() => {
    setPage(1)
  }, [total, pageSize])

  useEffect(() => {
    if (page > totalPages) setPage(totalPages)
  }, [page, totalPages])

  const start = (safePage - 1) * pageSize

  return {
    page: safePage,
    totalPages,
    start,
    pageSize,
    setPage,
  }
}

function SnapshotBatchPager({
  page,
  totalPages,
  onPrev,
  onNext,
}: {
  page: number
  totalPages: number
  onPrev: () => void
  onNext: () => void
}) {
  const t = useTranslations('snapshot')
  if (totalPages <= 1) return null
  return (
    <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
      <Button type="button" variant="outline" size="sm" disabled={page <= 1} onClick={onPrev}>
        {t('previous')}
      </Button>
      <span className="text-xs tabular-nums text-muted-foreground">
        {t('pageOf', { page, total: totalPages })}
      </span>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={page >= totalPages}
        onClick={onNext}
      >
        {t('next')}
      </Button>
    </div>
  )
}

function CharacterItemsGrid({
  items,
}: {
  items: BazaarItemRow[]
}) {
  const t = useTranslations('snapshot')
  const { page, totalPages, start, pageSize, setPage } = useBatchPage(
    items.length,
    BAZAAR_ITEMS_BATCH_SIZE,
  )
  const pageItems = useMemo(
    () => items.slice(start, start + pageSize),
    [items, start, pageSize],
  )
  const { nameById, upgradeClassById } = useWikiTradeItemMetadata(
    pageItems.map((row) => row.itemKey),
  )

  return (
    <div className="space-y-2">
      <p className="text-xs">{t('itemsHeading', { count: items.length })}</p>
      <div className="flex flex-wrap gap-2">
        {pageItems.map((row, i) => (
          <BazaarItemSprite
            key={`${row.itemKey}-${page}-${i}`}
            itemId={row.itemKey}
            title={nameById.get(row.itemKey) ?? row.itemKey}
            upgradeClass={upgradeClassById.get(row.itemKey) ?? null}
            amount={row.amount}
          />
        ))}
      </div>
      <SnapshotBatchPager
        page={page}
        totalPages={totalPages}
        onPrev={() => setPage((p) => Math.max(1, p - 1))}
        onNext={() => setPage((p) => Math.min(totalPages, p + 1))}
      />
    </div>
  )
}

function CharacterStoreItemsGrid({
  storeItems,
}: {
  storeItems: BazaarStoreItemRow[]
}) {
  const t = useTranslations('snapshot')
  const itemKeys = useMemo(() => storeItems.map((row) => row.itemKey), [storeItems])
  const { nameById, upgradeClassById } = useWikiTradeItemMetadata(itemKeys)

  return (
    <div className="space-y-2">
      <p className="text-xs">{t('storeItemsHeading', { count: storeItems.length })}</p>
      <div className="flex flex-wrap gap-2">
        {storeItems.map((row, i) => {
          const name = nameById.get(row.itemKey) ?? row.itemKey
          return (
            <BazaarItemSprite
              key={`${row.itemKey}-${i}`}
              itemId={row.itemKey}
              title={name}
              upgradeClass={upgradeClassById.get(row.itemKey) ?? null}
              amount={row.amount}
            />
          )
        })}
      </div>
    </div>
  )
}

function CharacterOutfitsGrid({
  outfits,
  character,
}: {
  outfits: BazaarOutfitEntry[]
  character: PublicCharacter
}) {
  const t = useTranslations('snapshot')
  const catalog = useTibiaWikiCatalog()
  const mergePopulationPct = useMergedPopulationPctGetter()
  const rarity = character.rarityPopulationPcts
  const { page, totalPages, start, pageSize, setPage } = useBatchPage(
    outfits.length,
    BAZAAR_OUTFITS_BATCH_SIZE,
  )
  const pageOutfits = useMemo(
    () => outfits.slice(start, start + pageSize),
    [outfits, start, pageSize],
  )

  return (
    <div className="space-y-2">
      <p className="text-xs">{t('outfitsHeading', { count: outfits.length })}</p>
      <div className="flex flex-wrap gap-2">
        {pageOutfits.map((entry, i) => (
          <BazaarOutfitSprite
            key={`o-${entry.lookTypeId}-${entry.type}-${page}-${i}`}
            entry={entry}
            populationPct={bazaarOutfitEntryPopulationPct(
              entry,
              rarity,
              mergePopulationPct,
              catalog?.outfits ?? [],
              character.sex,
            )}
          />
        ))}
      </div>
      <SnapshotBatchPager
        page={page}
        totalPages={totalPages}
        onPrev={() => setPage((p) => Math.max(1, p - 1))}
        onNext={() => setPage((p) => Math.min(totalPages, p + 1))}
      />
    </div>
  )
}

function CharacterMountsGrid({
  mounts,
  character,
}: {
  mounts: string[]
  character: PublicCharacter
}) {
  const t = useTranslations('snapshot')
  const catalog = useTibiaWikiCatalog()
  const mergePopulationPct = useMergedPopulationPctGetter()
  const rarity = character.rarityPopulationPcts
  const { page, totalPages, start, pageSize, setPage } = useBatchPage(
    mounts.length,
    BAZAAR_MOUNTS_BATCH_SIZE,
  )
  const pageMounts = useMemo(
    () => mounts.slice(start, start + pageSize),
    [mounts, start, pageSize],
  )

  return (
    <div className="space-y-2">
      <p className="text-xs">{t('mountsHeading', { count: mounts.length })}</p>
      <div className="flex flex-wrap gap-2">
        {pageMounts.map((mid, i) => {
          const mk = mid.trim()
          return (
            <BazaarMountSprite
              key={`m-${mid}-${page}-${i}`}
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
      <SnapshotBatchPager
        page={page}
        totalPages={totalPages}
        onPrev={() => setPage((p) => Math.max(1, p - 1))}
        onNext={() => setPage((p) => Math.min(totalPages, p + 1))}
      />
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
  const storeItems = c.storeItems ?? []
  const greaterGems = c.greaterGems ?? []
  const wikiItemCatalogKeys = useMemo(() => {
    if (!catalog?.items.length) return null
    const keys = new Set<string>()
    for (const row of catalog.items) {
      const k = bazaarTradeItemKey(row)
      if (k) keys.add(k)
    }
    return keys
  }, [catalog])
  const items = useMemo(
    () =>
      sortBazaarItemRows(normalizeBazaarItemRows(c.items), {
        catalogKeys: wikiItemCatalogKeys,
      }),
    [c.items, wikiItemCatalogKeys],
  )
  const sortedStoreItems = useMemo(
    () => sortBazaarItemRows(storeItems, { catalogKeys: wikiItemCatalogKeys }),
    [storeItems, wikiItemCatalogKeys],
  )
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

      {items.length > 0 ? <CharacterItemsGrid items={items} /> : null}

      {sortedStoreItems.length > 0 ? (
        <CharacterStoreItemsGrid storeItems={sortedStoreItems} />
      ) : null}

      {outfits.length > 0 ? <CharacterOutfitsGrid outfits={outfits} character={c} /> : null}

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

      {mounts.length > 0 ? <CharacterMountsGrid mounts={mounts} character={c} /> : null}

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
    </div>
  )
}

function CharacterBazaarCompact({ c }: { c: PublicCharacter }) {
  const t = useTranslations('snapshot')
  const storeLines = (c.storeItems ?? []).reduce((n, x) => n + x.amount, 0)
  const gl = c.gemLesser ?? 0
  const gr = c.gemRegular ?? 0
  const gg = c.gemGreater ?? 0
  const items = normalizeBazaarItemRows(c.items)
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
