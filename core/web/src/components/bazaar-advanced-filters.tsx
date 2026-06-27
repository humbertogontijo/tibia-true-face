'use client'

import type { ReactNode } from 'react'
import { useCallback, useMemo } from 'react'
import { useTranslations } from 'next-intl'
import { ImageOff } from 'lucide-react'
import { BazaarCatalogMultiSelect } from '@/components/bazaar-catalog-multi-select'
import { BazaarStaticFilterMultiToggleGroup, BazaarStaticFilterToggleGroup } from '@/components/bazaar-static-filter-toggle'
import { MinMaxFilter } from '@/components/min-max-filter'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'
import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldTitle,
} from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import {
  bazaarSortFieldOptions,
  BAZAAR_DEFAULT_RARE_COUNT_BAND,
  type BazaarListFilters,
  type BazaarSortDir,
  type BazaarSortField,
} from '@/lib/bazaar-auctions-query'
import {
  bazaarDirtyAccordionSections,
  type BazaarAccordionItemValue,
} from '@/lib/bazaar-filter-accordion-state'
import {
  BAZAAR_COMPENDIUM_COLUMN_GIFS,
  BAZAAR_FILTER_BID_SECTION_GIF,
  BAZAAR_FILTER_SECTION_GIFS,
  bazaarFilterBattleyeGifSrc,
  bazaarFilterVocationGifSrc,
} from '@/lib/bazaar-filter-gifs'
import { BAZAAR_TRANSFER_TYPE_FILTERS } from '@tibia-true-face/tibia-data'
import { cn } from '@/lib/utils'
import { fetchWikiItemPicks } from '@/lib/wiki-item-picks-api'
import {
  BAZAAR_SKILL_FILTER_KEYS,
  bazaarVocationFilterOptions,
  buildAchievementCompendiumLinkMaps,
  syncCompendiumOnAchievementIdsChange,
  syncCompendiumOnMountIdsChange,
  syncCompendiumOnOutfitKeysChange,
} from '@tibia-true-face/shared'
import type { PublicWikiCatalog } from '@tibia-true-face/tibia-wiki'

const metricsGrid = cn(
  'grid grid-cols-1 gap-3 *:min-w-0 *:self-start sm:grid-cols-2 sm:gap-4 xl:grid-cols-3',
)
const statsGrid = cn(
  'grid grid-cols-1 gap-3 *:min-w-0 *:self-start sm:grid-cols-2 sm:gap-4 lg:grid-cols-3',
)

/** Match `<Input>` width in responsive grids (`SelectTrigger` defaults to `w-fit`). */
const triggerFull = cn('w-full min-w-0')

const compendiumPairsGrid = cn(
  'grid grid-cols-1 gap-4 *:min-w-0 *:self-start lg:grid-cols-2 xl:grid-cols-3 xl:gap-6',
)
const compendiumPairCell = cn(
  'flex min-w-0 flex-col gap-3 p-2.5 sm:p-4',
)
const bidSortGrid = cn(
  'grid grid-cols-1 gap-3 *:min-w-0 *:self-start sm:gap-4 lg:grid-cols-2 lg:items-start',
)

const GIF_ICON_CLASS =
  'size-7 shrink-0 object-contain [image-rendering:pixelated]' as const

/** Radix Select disallows `value=""` on items; map to real filter state as `""` (no filter). */
const BAZAAR_SELECT_NO_FILTER = '__bazaar_no_filter__' as const

const BAZAAR_RARITY_SELECT_VALUES = ['mythic', 'rare', 'uncommon'] as const

function FilterSectionHeroIcon(props: { src: string | null }) {
  return (
    <span
      className="flex size-8 shrink-0 items-center justify-center rounded border border-border/60 bg-background/80"
      aria-hidden
    >
      {props.src ? (
        <img
          src={props.src}
          alt=""
          width={32}
          height={32}
          className={GIF_ICON_CLASS}
        />
      ) : (
        <ImageOff className="size-4 text-muted-foreground" aria-hidden />
      )}
    </span>
  )
}

function BazaarFilterAccordionTrigger(props: {
  sectionGif: string | null
  title: string
  hint?: string
  compact?: boolean
}) {
  return (
    <AccordionTrigger
      className={cn(
        'items-start px-3 hover:no-underline sm:px-4',
        props.compact ? 'py-2' : 'py-2.5',
        '[&>svg]:mt-1.5 [&>svg]:shrink-0',
      )}
    >
      <div className="flex min-w-0 flex-1 items-start gap-3 pr-2 text-left">
        <FilterSectionHeroIcon src={props.sectionGif} />
        <FieldGroup className="min-w-0 flex-1 gap-0.5">
          <FieldTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {props.title}
          </FieldTitle>
          {props.hint ? (
            <FieldDescription className="text-xs leading-snug">{props.hint}</FieldDescription>
          ) : null}
        </FieldGroup>
      </div>
    </AccordionTrigger>
  )
}

function AccordionPanelBody(props: {
  compact?: boolean
  children: ReactNode
}) {
  return (
    <div
      className={cn(
        'space-y-3 px-3 pb-3 sm:px-4 sm:pb-4',
        props.compact && 'space-y-2 pb-2.5',
      )}
    >
      <Separator />
      {props.children}
    </div>
  )
}

function CompendiumColumnHeading(props: { src: string; label: string }) {
  return (
    <FieldTitle className="flex min-w-0 items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
      <img
        src={props.src}
        alt=""
        width={28}
        height={28}
        className={GIF_ICON_CLASS}
      />
      {props.label}
    </FieldTitle>
  )
}

function BazaarRareCatalogCountFields(props: {
  idPrefix: string
  filters: BazaarListFilters
  setFilters: React.Dispatch<React.SetStateAction<BazaarListFilters>>
  minKey: 'minRareAchievements' | 'minRareMounts' | 'minRareOutfits'
  bandsKey: 'achievementRarities' | 'mountRarities' | 'outfitRarities'
  minLabel: string
  bandLabel: string
  hint: string
}) {
  const t = useTranslations('bazaar')
  const {
    idPrefix,
    filters,
    setFilters,
    minKey,
    bandsKey,
    minLabel,
    bandLabel,
    hint,
  } = props
  const minVal = filters[minKey]
  const bandVal = filters[bandsKey]
  return (
    <Field orientation="vertical" className="min-w-0 gap-2">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <Field orientation="vertical" className="min-w-0 gap-1.5">
          <FieldLabel htmlFor={`${idPrefix}-min`}>{minLabel}</FieldLabel>
          <Input
            id={`${idPrefix}-min`}
            inputMode="numeric"
            placeholder={t('minRareCountPlaceholder')}
            value={minVal}
            onChange={(e) => {
              const v = e.target.value.replace(/\D/g, '').slice(0, 3)
              setFilters((f) => {
                const bands = f[bandsKey]
                const nextBands =
                  v.trim() && bands.length === 0
                    ? [BAZAAR_DEFAULT_RARE_COUNT_BAND]
                    : bands
                return { ...f, [minKey]: v, [bandsKey]: nextBands }
              })
            }}
          />
        </Field>
        <BazaarStaticFilterMultiToggleGroup
          id={`${idPrefix}-band`}
          label={bandLabel}
          value={bandVal}
          onValueChange={(bands) =>
            setFilters((f) => ({
              ...f,
              [bandsKey]: bands,
              ...(bands.length === 0 ? { [minKey]: '' } : {}),
            }))
          }
          options={BAZAAR_RARITY_SELECT_VALUES.map((v) => ({
            value: v,
            label: t(`rarityBand.${v}`),
            ariaLabel: t(`rarityBand.${v}`),
          }))}
          compact
        />
      </div>
      <FieldDescription className="text-xs">{hint}</FieldDescription>
    </Field>
  )
}

function RareCountsDisclosure(props: {
  children: ReactNode
  compact?: boolean
}) {
  const t = useTranslations('bazaar')
  return (
    <details
      className={cn(
        'rounded-md border border-border/60 bg-muted/10',
        props.compact ? 'text-[13px]' : '',
      )}
    >
      <summary className="cursor-pointer select-none px-2.5 py-2 text-xs font-medium text-foreground marker:text-muted-foreground sm:px-3">
        {t('rareCountsToggle')}
      </summary>
      <div className="space-y-2 px-2.5 pb-2.5 sm:px-3 sm:pb-3">
        <Separator />
        {props.children}
      </div>
    </details>
  )
}

export type BazaarBidSortFiltersProps = {
  compact?: boolean
  filters: BazaarListFilters
  setFilters: React.Dispatch<React.SetStateAction<BazaarListFilters>>
  parsedSort: { field: BazaarSortField; order: BazaarSortDir }
  sortOrderChoices: { value: BazaarSortDir; label: string }[]
  onSortFieldChange: (field: BazaarSortField) => void
  onSortOrderChange: (order: BazaarSortDir) => void
}

export type BazaarAdvancedFiltersProps = BazaarBidSortFiltersProps & {
  /** From first paint / SSR — Radix `defaultValue` (uncontrolled). */
  defaultAccordionValues: readonly BazaarAccordionItemValue[]
  worldOptions: string[]
  worldNameSet: Set<string>
  wikiCatalog: PublicWikiCatalog | null
  wikiCatalogLoading?: boolean
  achievementPickItems: { id: string; name: string }[]
  bestiaryPickItems: { id: string; name: string }[]
  bosstiaryPickItems: { id: string; name: string }[]
  outfitPickItems: { id: string; name: string }[]
  storeOutfitPickItems: { id: string; name: string }[]
  mountPickItems: { id: string; name: string }[]
  storeMountPickItems: { id: string; name: string }[]
  questPickItems: { id: string; name: string }[]
  outfitTradeRarityPopulationPct?: Record<string, number>
}

export function BazaarAdvancedFilters(props: BazaarAdvancedFiltersProps) {
  const t = useTranslations('bazaar')
  const tCat = useTranslations('bazaarCatalog')
  const {
    compact = false,
    defaultAccordionValues,
    filters,
    setFilters,
    worldOptions,
    worldNameSet,
    wikiCatalog,
    wikiCatalogLoading = false,
    achievementPickItems,
    bestiaryPickItems,
    bosstiaryPickItems,
    outfitPickItems,
    storeOutfitPickItems,
    mountPickItems,
    storeMountPickItems,
    questPickItems,
    outfitTradeRarityPopulationPct,
    parsedSort,
    sortOrderChoices,
    onSortFieldChange,
    onSortOrderChange,
  } = props

  const compendiumLinkMaps = useMemo(
    () => (wikiCatalog ? buildAchievementCompendiumLinkMaps(wikiCatalog) : null),
    [wikiCatalog],
  )

  const searchCharacterItems = useCallback(
    async (q: string, selectedIds: readonly string[]) => {
      const qq = q.trim()
      if (!qq && selectedIds.length === 0) {
        return { items: [], upgradeClassById: {} }
      }
      return fetchWikiItemPicks({
        q: qq || undefined,
        ids: !qq && selectedIds.length > 0 ? selectedIds : undefined,
      })
    },
    [],
  )

  const characterItemRemoteSearch = useMemo(
    () => ({
      search: searchCharacterItems,
      closedHint: tCat('itemSearchClosedHint'),
      typeToSearchHint: tCat('typeToSearch'),
    }),
    [searchCharacterItems, tCat],
  )

  const blockGap = compact ? 'space-y-3' : 'space-y-4'

  const dirtySections = useMemo(
    () => bazaarDirtyAccordionSections(filters),
    [filters],
  )

  const accordionItemClass =
    'overflow-hidden rounded-md border-2 border-border/80 bg-muted/15 data-[state=open]:border-border'

  return (
    <div className="space-y-3 sm:space-y-4">
      {dirtySections.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5 gap-y-2">
          <FieldTitle className="text-xs font-medium text-muted-foreground">{t('activeFiltersLabel')}</FieldTitle>
          {dirtySections.map((id) => (
            <Badge key={id} variant="secondary" className="text-xs font-normal">
              {t(`activeSection.${id}`)}
            </Badge>
          ))}
        </div>
      ) : null}

      <Accordion
        type="multiple"
        defaultValue={[...defaultAccordionValues]}
        className="space-y-2 sm:space-y-3"
      >
        <AccordionItem value="bidSort" className={accordionItemClass}>
          <BazaarFilterAccordionTrigger
            compact={compact}
            sectionGif={BAZAAR_FILTER_BID_SECTION_GIF}
            title={t('groupBazaar')}
            hint={t('groupBazaarHint')}
          />
          <AccordionContent className="pb-0 pt-0">
            <AccordionPanelBody compact={compact}>
              <div className={bidSortGrid}>
                <MinMaxFilter
                  idPrefix="bazaar-bid"
                  minLabel={t('minBid')}
                  maxLabel={t('maxBid')}
                  minValue={filters.minBid}
                  maxValue={filters.maxBid}
                  onMinChange={(minBid) => setFilters((f) => ({ ...f, minBid }))}
                  onMaxChange={(maxBid) => setFilters((f) => ({ ...f, maxBid }))}
                  anyPlaceholder={t('any')}
                  fieldBasis="flex-[1_1_12rem]"
                />
                <div className="grid min-w-0 grid-cols-1 gap-3 *:self-start sm:gap-4">
                  <BazaarStaticFilterToggleGroup
                    id="bazaar-sort-field"
                    label={t('sortBy')}
                    value={parsedSort.field}
                    onValueChange={(v) => {
                      if (v) onSortFieldChange(v as BazaarSortField)
                    }}
                    options={bazaarSortFieldOptions.map((o) => ({
                      value: o.value,
                      label: t(`sortFields.${o.value}`),
                      ariaLabel: t(`sortFields.${o.value}`),
                    }))}
                  />
                  <BazaarStaticFilterToggleGroup
                    id="bazaar-sort-order"
                    label={t('order')}
                    value={parsedSort.order}
                    onValueChange={(v) => {
                      if (v) onSortOrderChange(v as BazaarSortDir)
                    }}
                    options={sortOrderChoices.map((o) => ({
                      value: o.value,
                      label: t(`sortOrder.${parsedSort.field}.${o.value}`),
                      ariaLabel: t(`sortOrder.${parsedSort.field}.${o.value}`),
                    }))}
                  />
                </div>
              </div>
            </AccordionPanelBody>
          </AccordionContent>
        </AccordionItem>

        <AccordionItem value="stats" className={accordionItemClass}>
          <BazaarFilterAccordionTrigger
            compact={compact}
            sectionGif={BAZAAR_FILTER_SECTION_GIFS.stats}
            title={t('groupStats')}
            hint={t('groupStatsHint')}
          />
          <AccordionContent className="pb-0 pt-0">
            <AccordionPanelBody compact={compact}>
              <div className={blockGap}>
                <div className={statsGrid}>
                  <Field orientation="vertical" className="min-w-0 gap-1.5">
                    <FieldLabel htmlFor="bazaar-q">{t('charName')}</FieldLabel>
                    <Input
                      id="bazaar-q"
                      placeholder={t('containsPlaceholder')}
                      value={filters.q}
                      onChange={(e) =>
                        setFilters((f) => ({ ...f, q: e.target.value }))
                      }
                    />
                  </Field>
                  <Field orientation="vertical" className="min-w-0 gap-1.5">
                    <FieldLabel htmlFor="bazaar-world">{t('world')}</FieldLabel>
                    <Select
                      value={
                        filters.world !== '' && worldNameSet.has(filters.world)
                          ? filters.world
                          : BAZAAR_SELECT_NO_FILTER
                      }
                      onValueChange={(v) =>
                        setFilters((f) => ({
                          ...f,
                          world: v === BAZAAR_SELECT_NO_FILTER ? '' : (v ?? ''),
                        }))
                      }
                    >
                      <SelectTrigger id="bazaar-world" className={triggerFull}>
                        <SelectValue placeholder={t('anyWorld')} />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={BAZAAR_SELECT_NO_FILTER}>
                          {t('anyWorld')}
                        </SelectItem>
                        {worldOptions.map((name) => (
                          <SelectItem key={name} value={name}>
                            {name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                  <BazaarStaticFilterMultiToggleGroup
                    id="bazaar-vocation"
                    label={t('vocationField')}
                    className="col-span-full"
                    value={filters.vocations}
                    onValueChange={(vocations) =>
                      setFilters((f) => ({ ...f, vocations }))
                    }
                    options={bazaarVocationFilterOptions.map((o) => ({
                      value: o.value,
                      label: (
                        <span className="flex items-center gap-1.5">
                          <img
                            src={bazaarFilterVocationGifSrc(o.value)}
                            alt=""
                            width={20}
                            height={20}
                            className="size-5 object-contain [image-rendering:pixelated]"
                          />
                          {t(`vocation.${o.value}`)}
                        </span>
                      ),
                      ariaLabel: t(`vocation.${o.value}`),
                    }))}
                  />
                </div>
                <div className={metricsGrid}>
                  <MinMaxFilter
                    idPrefix="bazaar-level"
                    minLabel={t('minLevel')}
                    maxLabel={t('maxLevel')}
                    minValue={filters.minLevel}
                    maxValue={filters.maxLevel}
                    onMinChange={(minLevel) =>
                      setFilters((f) => ({ ...f, minLevel }))
                    }
                    onMaxChange={(maxLevel) =>
                      setFilters((f) => ({ ...f, maxLevel }))
                    }
                    anyPlaceholder={t('any')}
                  />
                  <MinMaxFilter
                    idPrefix="bazaar-animus"
                    minLabel={t('minAnimusMasteries')}
                    maxLabel={t('maxAnimusMasteries')}
                    minValue={filters.minAnimusMasteries}
                    maxValue={filters.maxAnimusMasteries}
                    onMinChange={(minAnimusMasteries) =>
                      setFilters((f) => ({ ...f, minAnimusMasteries }))
                    }
                    onMaxChange={(maxAnimusMasteries) =>
                      setFilters((f) => ({ ...f, maxAnimusMasteries }))
                    }
                    anyPlaceholder={t('any')}
                  />
                  <div className="col-span-full flex min-w-0 flex-col gap-3">
                    <BazaarStaticFilterMultiToggleGroup
                      id="bazaar-skill"
                      label={t('skillField')}
                      value={filters.skillKeys}
                      onValueChange={(skillKeys) =>
                        setFilters((f) => ({
                          ...f,
                          skillKeys,
                          minSkill: skillKeys.length > 0 ? f.minSkill : '',
                          maxSkill: skillKeys.length > 0 ? f.maxSkill : '',
                        }))
                      }
                      options={BAZAAR_SKILL_FILTER_KEYS.map((k) => ({
                        value: k,
                        label: t(`skillKeys.${k}`),
                        ariaLabel: t(`skillKeys.${k}`),
                      }))}
                    />
                    <MinMaxFilter
                      idPrefix="bazaar-skill-val"
                      minLabel={t('skillMin')}
                      maxLabel={t('skillMax')}
                      minValue={filters.minSkill}
                      maxValue={filters.maxSkill}
                      onMinChange={(minSkill) =>
                        setFilters((f) => ({ ...f, minSkill }))
                      }
                      onMaxChange={(maxSkill) =>
                        setFilters((f) => ({ ...f, maxSkill }))
                      }
                      anyPlaceholder={t('any')}
                      disabled={filters.skillKeys.length === 0}
                      pairLayout="column"
                      fieldBasis="w-full"
                    />
                  </div>
                </div>
                <div className="flex min-w-0 flex-col gap-3">
                  <BazaarStaticFilterMultiToggleGroup<'release' | 'dated'>
                    id="bazaar-battleye"
                    label={t('battleyeWorld')}
                    value={filters.battleyeTypes}
                    onValueChange={(battleyeTypes) =>
                      setFilters((f) => ({ ...f, battleyeTypes }))
                    }
                    options={[
                      {
                        value: 'release',
                        label: (
                          <span className="flex items-center gap-1.5">
                            <img
                              src={bazaarFilterBattleyeGifSrc('release')!}
                              alt=""
                              width={20}
                              height={20}
                              className="size-5 object-contain [image-rendering:pixelated]"
                            />
                            {t('battleyeRelease')}
                          </span>
                        ),
                        ariaLabel: t('battleyeRelease'),
                      },
                      {
                        value: 'dated',
                        label: (
                          <span className="flex items-center gap-1.5">
                            <img
                              src={bazaarFilterBattleyeGifSrc('dated')!}
                              alt=""
                              width={20}
                              height={20}
                              className="size-5 object-contain [image-rendering:pixelated]"
                            />
                            {t('battleyeDated')}
                          </span>
                        ),
                        ariaLabel: t('battleyeDated'),
                      },
                    ]}
                  />
                  <Field orientation="vertical" className="min-w-0 gap-2">
                    <FieldTitle className="text-sm font-medium leading-none">{t('worldTransferType')}</FieldTitle>
                    <FieldGroup className="flex flex-row flex-wrap gap-2">
                      {BAZAAR_TRANSFER_TYPE_FILTERS.map((tt) => (
                        <div key={tt} className="flex min-h-6 items-center gap-2">
                          <Checkbox
                            id={`bazaar-tt-${tt}`}
                            checked={filters.transferTypes.includes(tt)}
                            onCheckedChange={(c) => {
                              const on = c === true
                              setFilters((f) => {
                                const next = new Set(f.transferTypes)
                                if (on) next.add(tt)
                                else next.delete(tt)
                                return {
                                  ...f,
                                  transferTypes: BAZAAR_TRANSFER_TYPE_FILTERS.filter(
                                    (x) => next.has(x),
                                  ),
                                }
                              })
                            }}
                          />
                          <Label
                            htmlFor={`bazaar-tt-${tt}`}
                            className="cursor-pointer text-sm font-normal"
                          >
                            {t(`transferType_${tt}`)}
                          </Label>
                        </div>
                      ))}
                    </FieldGroup>
                  </Field>
                </div>
              </div>
            </AccordionPanelBody>
          </AccordionContent>
        </AccordionItem>

        <AccordionItem value="accomplishments" className={accordionItemClass}>
          <BazaarFilterAccordionTrigger
            compact={compact}
            sectionGif={BAZAAR_FILTER_SECTION_GIFS.accomplishments}
            title={t('groupAccomplishments')}
            hint={t('groupAccomplishmentsHint')}
          />
          <AccordionContent className="pb-0 pt-0">
            <AccordionPanelBody compact={compact}>
              <div className={blockGap}>
                {wikiCatalogLoading ? (
                  <FieldDescription className="text-xs">{t('wikiLoading')}</FieldDescription>
                ) : !wikiCatalog ? (
                  <FieldDescription className="text-xs">{t('wikiMissing')}</FieldDescription>
                ) : null}
                <div className={compendiumPairsGrid}>
                  <div className={compendiumPairCell}>
                    <CompendiumColumnHeading
                      src={BAZAAR_COMPENDIUM_COLUMN_GIFS.achievement}
                      label={t('achievements')}
                    />
                    <MinMaxFilter
                      idPrefix="bazaar-ap"
                      minLabel={t('minAp')}
                      maxLabel={t('maxAp')}
                      minValue={filters.minAchievementPoints}
                      maxValue={filters.maxAchievementPoints}
                      onMinChange={(minAchievementPoints) =>
                        setFilters((f) => ({ ...f, minAchievementPoints }))
                      }
                      onMaxChange={(maxAchievementPoints) =>
                        setFilters((f) => ({ ...f, maxAchievementPoints }))
                      }
                      anyPlaceholder={t('any')}
                    />
                    <BazaarCatalogMultiSelect
                      className="min-w-0 max-w-full"
                      id="bazaar-ach"
                      label={t('achievements')}
                      searchPlaceholder={tCat('searchPlaceholder')}
                      emptyHint={tCat('emptyHint')}
                      items={achievementPickItems}
                      value={filters.achievementIds}
                      onChange={(achievementIds) =>
                        setFilters((f) => {
                          const synced = syncCompendiumOnAchievementIdsChange(
                            f.achievementIds,
                            achievementIds,
                            f.outfitKeys,
                            f.mountIds,
                            compendiumLinkMaps,
                          )
                          return {
                            ...f,
                            achievementIds: synced.achievementIds,
                            outfitKeys: synced.outfitKeys,
                            mountIds: synced.mountIds,
                          }
                        })
                      }
                      rarityMetric="achievement"
                    />
                    <RareCountsDisclosure compact={compact}>
                      <BazaarRareCatalogCountFields
                        idPrefix="bazaar-rare-ach"
                        filters={filters}
                        setFilters={setFilters}
                        minKey="minRareAchievements"
                        bandsKey="achievementRarities"
                        minLabel={t('minRareAchievements')}
                        bandLabel={t('rarityAtLeast')}
                        hint={t('rarityByCountHint')}
                      />
                    </RareCountsDisclosure>
                  </div>
                  <div className={compendiumPairCell}>
                    <CompendiumColumnHeading
                      src={BAZAAR_COMPENDIUM_COLUMN_GIFS.bestiary}
                      label={t('bestiaryCreatures')}
                    />
                    <MinMaxFilter
                      idPrefix="bazaar-charm"
                      minLabel={t('minCharm')}
                      maxLabel={t('maxCharm')}
                      minValue={filters.minCharmPoints}
                      maxValue={filters.maxCharmPoints}
                      onMinChange={(minCharmPoints) =>
                        setFilters((f) => ({ ...f, minCharmPoints }))
                      }
                      onMaxChange={(maxCharmPoints) =>
                        setFilters((f) => ({ ...f, maxCharmPoints }))
                      }
                      anyPlaceholder={t('any')}
                    />
                    <BazaarCatalogMultiSelect
                      className="min-w-0 max-w-full"
                      id="bazaar-beast"
                      label={t('bestiaryCreatures')}
                      searchPlaceholder={tCat('searchPlaceholder')}
                      emptyHint={tCat('emptyHint')}
                      items={bestiaryPickItems}
                      value={filters.bestiarySlugs}
                      onChange={(bestiarySlugs) =>
                        setFilters((f) => ({ ...f, bestiarySlugs }))
                      }
                      rarityMetric="bestiary"
                    />
                  </div>
                  <div className={compendiumPairCell}>
                    <CompendiumColumnHeading
                      src={BAZAAR_COMPENDIUM_COLUMN_GIFS.bosstiary}
                      label={t('bosstiaryBosses')}
                    />
                    <MinMaxFilter
                      idPrefix="bazaar-bp"
                      minLabel={t('minBp')}
                      maxLabel={t('maxBp')}
                      minValue={filters.minBossPoints}
                      maxValue={filters.maxBossPoints}
                      onMinChange={(minBossPoints) =>
                        setFilters((f) => ({ ...f, minBossPoints }))
                      }
                      onMaxChange={(maxBossPoints) =>
                        setFilters((f) => ({ ...f, maxBossPoints }))
                      }
                      anyPlaceholder={t('any')}
                    />
                    <BazaarCatalogMultiSelect
                      className="min-w-0 max-w-full"
                      id="bazaar-boss"
                      label={t('bosstiaryBosses')}
                      searchPlaceholder={tCat('searchPlaceholder')}
                      emptyHint={tCat('emptyHint')}
                      items={bosstiaryPickItems}
                      value={filters.bosstiarySlugs}
                      onChange={(bosstiarySlugs) =>
                        setFilters((f) => ({ ...f, bosstiarySlugs }))
                      }
                      rarityMetric="bosstiary"
                    />
                  </div>
                </div>
              </div>
            </AccordionPanelBody>
          </AccordionContent>
        </AccordionItem>

        <AccordionItem value="outfits" className={accordionItemClass}>
          <BazaarFilterAccordionTrigger
            compact={compact}
            sectionGif={BAZAAR_FILTER_SECTION_GIFS.outfits}
            title={t('groupOutfits')}
            hint={t('groupOutfitsHint')}
          />
          <AccordionContent className="pb-0 pt-0">
            <AccordionPanelBody compact={compact}>
              <div className={blockGap}>
                <div className="flex min-w-0 flex-col gap-1.5">
                  <BazaarStaticFilterMultiToggleGroup<'male' | 'female'>
                    id="bazaar-outfit-rarity-gender"
                    label={t('outfitGender')}
                    value={filters.outfitGenders}
                    onValueChange={(outfitGenders) =>
                      setFilters((f) => ({ ...f, outfitGenders }))
                    }
                    options={[
                      {
                        value: 'male',
                        label: t('outfitGenderMale'),
                        ariaLabel: t('outfitGenderMale'),
                      },
                      {
                        value: 'female',
                        label: t('outfitGenderFemale'),
                        ariaLabel: t('outfitGenderFemale'),
                      },
                    ]}
                  />
                  <FieldDescription className="text-xs">
                    {t('outfitGenderHint')}
                  </FieldDescription>
                </div>
                <div className={metricsGrid}>
                  <BazaarCatalogMultiSelect
                    className="min-w-0 max-w-full"
                    id="bazaar-outfit"
                    label={t('outfits')}
                    searchPlaceholder={tCat('searchPlaceholder')}
                    emptyHint={tCat('emptyHint')}
                    items={outfitPickItems}
                    value={filters.outfitKeys}
                    onChange={(outfitKeys) =>
                      setFilters((f) => {
                        const synced = syncCompendiumOnOutfitKeysChange(
                          f.outfitKeys,
                          outfitKeys,
                          f.achievementIds,
                          f.mountIds,
                          compendiumLinkMaps,
                        )
                        return {
                          ...f,
                          achievementIds: synced.achievementIds,
                          outfitKeys: synced.outfitKeys,
                          mountIds: synced.mountIds,
                        }
                      })
                    }
                    rarityPopulationMap={outfitTradeRarityPopulationPct}
                  />
                  <BazaarCatalogMultiSelect
                    className="min-w-0 max-w-full"
                    id="bazaar-store-outfit"
                    label={t('storeOutfits')}
                    searchPlaceholder={tCat('searchPlaceholder')}
                    emptyHint={tCat('emptyHint')}
                    items={storeOutfitPickItems}
                    value={filters.storeOutfitKeys}
                    onChange={(storeOutfitKeys) =>
                      setFilters((f) => ({ ...f, storeOutfitKeys }))
                    }
                  />
                </div>
                <RareCountsDisclosure compact={compact}>
                  <BazaarRareCatalogCountFields
                    idPrefix="bazaar-rare-outfit"
                    filters={filters}
                    setFilters={setFilters}
                    minKey="minRareOutfits"
                    bandsKey="outfitRarities"
                    minLabel={t('minRareOutfits')}
                    bandLabel={t('rarityAtLeast')}
                    hint={t('rarityTradeOutfitsHint')}
                  />
                </RareCountsDisclosure>
              </div>
            </AccordionPanelBody>
          </AccordionContent>
        </AccordionItem>

        <AccordionItem value="mounts" className={accordionItemClass}>
          <BazaarFilterAccordionTrigger
            compact={compact}
            sectionGif={BAZAAR_FILTER_SECTION_GIFS.mounts}
            title={t('groupMounts')}
            hint={t('groupMountsHint')}
          />
          <AccordionContent className="pb-0 pt-0">
            <AccordionPanelBody compact={compact}>
              <div className={blockGap}>
                <div className={metricsGrid}>
                  <BazaarCatalogMultiSelect
                    className="min-w-0 max-w-full"
                    id="bazaar-mount"
                    label={t('mounts')}
                    searchPlaceholder={tCat('searchPlaceholder')}
                    emptyHint={tCat('emptyHint')}
                    items={mountPickItems}
                    value={filters.mountIds}
                    onChange={(mountIds) =>
                      setFilters((f) => {
                        const synced = syncCompendiumOnMountIdsChange(
                          f.mountIds,
                          mountIds,
                          f.achievementIds,
                          f.outfitKeys,
                          compendiumLinkMaps,
                        )
                        return {
                          ...f,
                          achievementIds: synced.achievementIds,
                          outfitKeys: synced.outfitKeys,
                          mountIds: synced.mountIds,
                        }
                      })
                    }
                    rarityMetric="mount"
                  />
                  <BazaarCatalogMultiSelect
                    className="min-w-0 max-w-full"
                    id="bazaar-store-mount"
                    label={t('storeMounts')}
                    searchPlaceholder={tCat('searchPlaceholder')}
                    emptyHint={tCat('emptyHint')}
                    items={storeMountPickItems}
                    value={filters.storeMountIds}
                    onChange={(storeMountIds) =>
                      setFilters((f) => ({ ...f, storeMountIds }))
                    }
                  />
                </div>
                <RareCountsDisclosure compact={compact}>
                  <BazaarRareCatalogCountFields
                    idPrefix="bazaar-rare-mount"
                    filters={filters}
                    setFilters={setFilters}
                    minKey="minRareMounts"
                    bandsKey="mountRarities"
                    minLabel={t('minRareMounts')}
                    bandLabel={t('rarityAtLeast')}
                    hint={t('rarityByCountHint')}
                  />
                </RareCountsDisclosure>
              </div>
            </AccordionPanelBody>
          </AccordionContent>
        </AccordionItem>

        <AccordionItem value="quests" className={accordionItemClass}>
          <BazaarFilterAccordionTrigger
            compact={compact}
            sectionGif={BAZAAR_FILTER_SECTION_GIFS.quests}
            title={t('groupQuests')}
            hint={t('groupQuestsHint')}
          />
          <AccordionContent className="pb-0 pt-0">
            <AccordionPanelBody compact={compact}>
              <div className={blockGap}>
                <BazaarCatalogMultiSelect
                  className="min-w-0 max-w-full"
                  id="bazaar-quests"
                  label={t('questLines')}
                  searchPlaceholder={tCat('searchPlaceholder')}
                  emptyHint={tCat('emptyHint')}
                  items={questPickItems}
                  value={filters.questKeys}
                  onChange={(questKeys) =>
                    setFilters((f) => ({ ...f, questKeys }))
                  }
                  rarityMetric="quest"
                />
              </div>
            </AccordionPanelBody>
          </AccordionContent>
        </AccordionItem>

        <AccordionItem value="characterItems" className={accordionItemClass}>
          <BazaarFilterAccordionTrigger
            compact={compact}
            sectionGif={BAZAAR_FILTER_SECTION_GIFS.characterItems}
            title={t('groupCharacterItems')}
            hint={t('groupCharacterItemsHint')}
          />
          <AccordionContent className="pb-0 pt-0">
            <AccordionPanelBody compact={compact}>
              <div className={blockGap}>
                <BazaarCatalogMultiSelect
                  className="min-w-0 max-w-full"
                  id="bazaar-character-items"
                  label={t('characterItems')}
                  searchPlaceholder={tCat('searchPlaceholder')}
                  emptyHint={tCat('emptyHint')}
                  remoteSearch={characterItemRemoteSearch}
                  value={filters.characterItemKeys}
                  onChange={(characterItemKeys) =>
                    setFilters((f) => ({ ...f, characterItemKeys }))
                  }
                />
              </div>
            </AccordionPanelBody>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </div>
  )
}
