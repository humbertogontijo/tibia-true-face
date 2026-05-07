'use client'

import type { ReactNode } from 'react'
import { useMemo } from 'react'
import { useTranslations } from 'next-intl'
import { ImageOff } from 'lucide-react'
import { BazaarCatalogMultiSelect } from '@/components/bazaar-catalog-multi-select'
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
  type BazaarBattleyeFilter,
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
import {
  BAZAAR_SKILL_FILTER_KEYS,
  bazaarVocationFilterOptions,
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

function BazaarVocationAnyGlyph() {
  return (
    <span
      aria-hidden
      className="flex size-6 shrink-0 items-center justify-center rounded border border-border/50 bg-muted/30 text-sm font-semibold leading-none tabular-nums text-muted-foreground"
    >
      *
    </span>
  )
}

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
  bandKey: 'achievementRarity' | 'mountRarity' | 'outfitRarity'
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
    bandKey,
    minLabel,
    bandLabel,
    hint,
  } = props
  const minVal = filters[minKey]
  const bandVal = filters[bandKey]
  return (
    <Field orientation="vertical" className="min-w-0 gap-2">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <Field orientation="vertical" className="min-w-0 gap-1.5">
          <FieldLabel htmlFor={`${idPrefix}-min`}>{minLabel}</FieldLabel>
          <Input
            id={`${idPrefix}-min`}
            inputMode="numeric"
            placeholder={t('any')}
            value={minVal}
            onChange={(e) => {
              const v = e.target.value.replace(/\D/g, '').slice(0, 3)
              setFilters((f) => ({ ...f, [minKey]: v }))
            }}
          />
        </Field>
        <Field orientation="vertical" className="min-w-0 gap-1.5">
          <FieldLabel htmlFor={`${idPrefix}-band`}>{bandLabel}</FieldLabel>
          <Select
            value={bandVal.trim() ? bandVal : BAZAAR_SELECT_NO_FILTER}
            onValueChange={(v) => {
              const nextBand = v === BAZAAR_SELECT_NO_FILTER ? '' : v
              setFilters((f) => ({
                ...f,
                [bandKey]: nextBand,
                ...(nextBand === '' ? { [minKey]: '' } : {}),
              }))
            }}
          >
            <SelectTrigger id={`${idPrefix}-band`} className={triggerFull}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={BAZAAR_SELECT_NO_FILTER}>{t('any')}</SelectItem>
              {BAZAAR_RARITY_SELECT_VALUES.map((v) => (
                <SelectItem key={v} value={v}>
                  {t(`rarityBand.${v}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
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
  achievementPickItems: { slug: string; name: string }[]
  bestiaryPickItems: { slug: string; name: string }[]
  bosstiaryPickItems: { slug: string; name: string }[]
  outfitPickItems: { slug: string; name: string }[]
  storeOutfitPickItems: { slug: string; name: string }[]
  mountPickItems: { slug: string; name: string }[]
  storeMountPickItems: { slug: string; name: string }[]
  questPickItems: { slug: string; name: string }[]
  featuredItemPickItems: { slug: string; name: string }[]
  outfitTradeRarityPopulationPct?: Record<string, number>
  itemTradeRarityPopulationPct?: Record<string, number>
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
    achievementPickItems,
    bestiaryPickItems,
    bosstiaryPickItems,
    outfitPickItems,
    storeOutfitPickItems,
    mountPickItems,
    storeMountPickItems,
    questPickItems,
    featuredItemPickItems,
    outfitTradeRarityPopulationPct,
    itemTradeRarityPopulationPct,
    parsedSort,
    sortOrderChoices,
    onSortFieldChange,
    onSortOrderChange,
  } = props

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
                <div className="grid min-w-0 grid-cols-1 gap-3 *:self-start sm:grid-cols-2 sm:gap-4">
                  <Field orientation="vertical" className="min-w-0 gap-1.5">
                    <FieldLabel htmlFor="bazaar-sort-field">{t('sortBy')}</FieldLabel>
                    <Select
                      value={parsedSort.field}
                      onValueChange={(v) => onSortFieldChange(v as BazaarSortField)}
                    >
                      <SelectTrigger id="bazaar-sort-field" className={triggerFull}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {bazaarSortFieldOptions.map((o) => (
                          <SelectItem key={o.value} value={o.value}>
                            {t(`sortFields.${o.value}`)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                  <Field orientation="vertical" className="min-w-0 gap-1.5">
                    <FieldLabel htmlFor="bazaar-sort-order">{t('order')}</FieldLabel>
                    <Select
                      value={parsedSort.order}
                      onValueChange={(v) => onSortOrderChange(v as BazaarSortDir)}
                    >
                      <SelectTrigger id="bazaar-sort-order" className={triggerFull}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {sortOrderChoices.map((o) => (
                          <SelectItem key={o.value} value={o.value}>
                            {t(`sortOrder.${parsedSort.field}.${o.value}`)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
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
                  <Field orientation="vertical" className="min-w-0 gap-1.5">
                    <FieldLabel htmlFor="bazaar-vocation">{t('vocationField')}</FieldLabel>
                    <Select
                      value={
                        filters.vocation === ''
                          ? BAZAAR_SELECT_NO_FILTER
                          : filters.vocation
                      }
                      onValueChange={(v) =>
                        setFilters((f) => ({
                          ...f,
                          vocation:
                            v === BAZAAR_SELECT_NO_FILTER ? '' : (v ?? ''),
                        }))
                      }
                    >
                      <SelectTrigger id="bazaar-vocation" className={triggerFull}>
                        <SelectValue placeholder={t('anyVocation')} />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={BAZAAR_SELECT_NO_FILTER}>
                          <span className="flex items-center gap-2">
                            <BazaarVocationAnyGlyph />
                            {t('anyVocation')}
                          </span>
                        </SelectItem>
                        {bazaarVocationFilterOptions.map((o) => (
                          <SelectItem key={o.value} value={o.value}>
                            <span className="flex items-center gap-2">
                              <img
                                src={bazaarFilterVocationGifSrc(o.value)}
                                alt=""
                                width={24}
                                height={24}
                                className="size-6 object-contain [image-rendering:pixelated]"
                              />
                              {t(`vocation.${o.value}`)}
                            </span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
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
                    <Field orientation="vertical" className="min-w-0 gap-1.5">
                      <FieldLabel htmlFor="bazaar-skill">{t('skillField')}</FieldLabel>
                      <Select
                        value={
                          filters.skillKey === ''
                            ? BAZAAR_SELECT_NO_FILTER
                            : filters.skillKey
                        }
                        onValueChange={(v) => {
                          const key =
                            v === BAZAAR_SELECT_NO_FILTER ? '' : (v ?? '')
                          setFilters((f) => ({
                            ...f,
                            skillKey: key,
                            minSkill: key ? f.minSkill : '',
                            maxSkill: key ? f.maxSkill : '',
                          }))
                        }}
                      >
                        <SelectTrigger id="bazaar-skill" className={triggerFull}>
                          <SelectValue placeholder={t('anySkill')} />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={BAZAAR_SELECT_NO_FILTER}>
                            {t('anySkill')}
                          </SelectItem>
                          {BAZAAR_SKILL_FILTER_KEYS.map((k) => (
                            <SelectItem key={k} value={k}>
                              {t(`skillKeys.${k}`)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </Field>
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
                      disabled={!filters.skillKey}
                      pairLayout="column"
                      fieldBasis="w-full"
                    />
                  </div>
                </div>
                <div className="flex min-w-0 flex-col gap-3">
                  <Field orientation="vertical" className="min-w-0 gap-1.5">
                    <FieldLabel htmlFor="bazaar-battleye">{t('battleyeWorld')}</FieldLabel>
                    <Select
                      value={filters.battleyeFilter}
                      onValueChange={(v) =>
                        setFilters((f) => ({
                          ...f,
                          battleyeFilter: v as BazaarBattleyeFilter,
                        }))
                      }
                    >
                      <SelectTrigger id="bazaar-battleye" className={triggerFull}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="any">{t('battleyeAny')}</SelectItem>
                        <SelectItem value="release">
                          <span className="flex items-center gap-2">
                            <img
                              src={bazaarFilterBattleyeGifSrc('release')!}
                              alt=""
                              width={24}
                              height={24}
                              className="size-6 object-contain [image-rendering:pixelated]"
                            />
                            {t('battleyeRelease')}
                          </span>
                        </SelectItem>
                        <SelectItem value="dated">
                          <span className="flex items-center gap-2">
                            <img
                              src={bazaarFilterBattleyeGifSrc('dated')!}
                              alt=""
                              width={24}
                              height={24}
                              className="size-6 object-contain [image-rendering:pixelated]"
                            />
                            {t('battleyeDated')}
                          </span>
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </Field>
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
                {!wikiCatalog ? (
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
                      value={filters.achievementSlugs}
                      onChange={(achievementSlugs) =>
                        setFilters((f) => ({ ...f, achievementSlugs }))
                      }
                      rarityMetric="achievement"
                    />
                    <RareCountsDisclosure compact={compact}>
                      <BazaarRareCatalogCountFields
                        idPrefix="bazaar-rare-ach"
                        filters={filters}
                        setFilters={setFilters}
                        minKey="minRareAchievements"
                        bandKey="achievementRarity"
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
                <Field orientation="vertical" className="min-w-0 gap-1.5">
                  <FieldLabel htmlFor="bazaar-outfit-rarity-gender">
                    {t('outfitGender')}
                  </FieldLabel>
                  <Select
                    value={filters.outfitGender}
                    onValueChange={(v) =>
                      setFilters((f) => ({
                        ...f,
                        outfitGender:
                          v === 'female' ? 'female' : v === 'male' ? 'male' : 'any',
                      }))
                    }
                  >
                    <SelectTrigger id="bazaar-outfit-rarity-gender" className={triggerFull}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="any">{t('outfitGenderAny')}</SelectItem>
                      <SelectItem value="male">{t('outfitGenderMale')}</SelectItem>
                      <SelectItem value="female">{t('outfitGenderFemale')}</SelectItem>
                    </SelectContent>
                  </Select>
                  <FieldDescription className="text-xs">
                    {t('outfitGenderHint')}
                  </FieldDescription>
                </Field>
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
                      setFilters((f) => ({ ...f, outfitKeys }))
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
                    bandKey="outfitRarity"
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
                      setFilters((f) => ({ ...f, mountIds }))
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
                    bandKey="mountRarity"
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

        <AccordionItem value="featured" className={accordionItemClass}>
          <BazaarFilterAccordionTrigger
            compact={compact}
            sectionGif={BAZAAR_FILTER_SECTION_GIFS.featured}
            title={t('groupFeaturedItems')}
            hint={t('groupFeaturedItemsHint')}
          />
          <AccordionContent className="pb-0 pt-0">
            <AccordionPanelBody compact={compact}>
              <div className={blockGap}>
                <BazaarCatalogMultiSelect
                  className="min-w-0 max-w-full"
                  id="bazaar-featured-items"
                  label={t('featuredItems')}
                  searchPlaceholder={tCat('searchPlaceholder')}
                  emptyHint={tCat('emptyHint')}
                  items={featuredItemPickItems}
                  value={filters.featuredItemKeys}
                  onChange={(featuredItemKeys) =>
                    setFilters((f) => ({ ...f, featuredItemKeys }))
                  }
                  rarityPopulationMap={itemTradeRarityPopulationPct}
                />
              </div>
            </AccordionPanelBody>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </div>
  )
}
