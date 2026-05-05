'use client'

import type { ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { BazaarCatalogMultiSelect } from '@/components/bazaar-catalog-multi-select'
import { MinMaxFilter } from '@/components/min-max-filter'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  bazaarSortFieldOptions,
  type BazaarBattleyeFilter,
  type BazaarListFilters,
  type BazaarSortDir,
  type BazaarSortField,
} from '@/lib/bazaar-auctions-query'
import { BAZAAR_TRANSFER_TYPE_FILTERS } from '@tibia-true-face/tibia-data'
import { cn } from '@/lib/utils'
import {
  BAZAAR_SKILL_FILTER_KEYS,
  bazaarVocationFilterOptions,
} from '@tibia-true-face/shared'
import type { PublicWikiCatalog } from '@tibia-true-face/tibia-wiki'

const metricsGrid = cn(
  'grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 [&>*]:min-w-0 sm:gap-4',
)
const statsGrid = cn(
  'grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-3 lg:grid-cols-3 [&>*]:min-w-0',
)
const compendiumPairsGrid = cn(
  'grid grid-cols-1 gap-4 xl:grid-cols-3 xl:gap-6 [&>*]:min-w-0',
)
const compendiumPairCell = cn('flex min-w-0 flex-col gap-2 p-2.5 sm:gap-3 sm:p-4')
const bidSortGrid = cn(
  'grid grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-2 lg:items-start [&>*]:min-w-0',
)

/** Radix Select disallows `value=""` on items; map to real filter state as `""` (no filter). */
const BAZAAR_SELECT_NO_FILTER = '__bazaar_no_filter__' as const

const BAZAAR_RARITY_SELECT_VALUES = ['mythic', 'rare', 'uncommon'] as const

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
    <div className="flex min-w-0 flex-col gap-2">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={`${idPrefix}-min`}>{minLabel}</Label>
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
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={`${idPrefix}-band`}>{bandLabel}</Label>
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
            <SelectTrigger id={`${idPrefix}-band`}>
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
        </div>
      </div>
      <p className="text-xs text-muted-foreground">{hint}</p>
    </div>
  )
}

function AdvancedFilterSection(props: {
  title: string
  hint?: string
  children: ReactNode
  density?: 'default' | 'compact'
}) {
  return (
    <section
      className={cn(
        'space-y-2 sm:space-y-3',
        props.density === 'compact'
          ? 'px-2.5 py-2.5 sm:px-4 sm:py-4'
          : 'px-3 py-3 sm:px-4 sm:py-4',
      )}
    >
      <header className="space-y-0.5">
        <h2 className="text-xs">{props.title}</h2>
        {props.hint ? <p className="text-xs">{props.hint}</p> : null}
      </header>
      <div className="space-y-3">{props.children}</div>
    </section>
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

/** Bid range + sort controls, shown outside the expandable “more filters” panel. */
export function BazaarBidSortFilters(props: BazaarBidSortFiltersProps) {
  const t = useTranslations('bazaar')
  const {
    compact = false,
    filters,
    setFilters,
    parsedSort,
    sortOrderChoices,
    onSortFieldChange,
    onSortOrderChange,
  } = props
  const density = compact ? ('compact' as const) : undefined

  return (
    <AdvancedFilterSection
      title={t('groupBazaar')}
      hint={t('groupBazaarHint')}
      density={density}
    >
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
        <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor="bazaar-sort-field">{t('sortBy')}</Label>
            <Select
              value={parsedSort.field}
              onValueChange={(v) => onSortFieldChange(v as BazaarSortField)}
            >
              <SelectTrigger id="bazaar-sort-field">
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
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor="bazaar-sort-order">{t('order')}</Label>
            <Select
              value={parsedSort.order}
              onValueChange={(v) => onSortOrderChange(v as BazaarSortDir)}
            >
              <SelectTrigger id="bazaar-sort-order">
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
          </div>
        </div>
      </div>
    </AdvancedFilterSection>
  )
}

export type BazaarAdvancedFiltersProps = {
  compact?: boolean
  filters: BazaarListFilters
  setFilters: React.Dispatch<React.SetStateAction<BazaarListFilters>>
  worldOptions: string[]
  worldNameSet: Set<string>
  wikiCatalog: PublicWikiCatalog | null
  achievementPickItems: { slug: string; name: string }[]
  bestiaryPickItems: { slug: string; name: string }[]
  bosstiaryPickItems: { slug: string; name: string }[]
  outfitPickItems: { slug: string; name: string }[]
  /** Store-only outfits (`bought === true` on TibiaWiki). */
  storeOutfitPickItems: { slug: string; name: string }[]
  mountPickItems: { slug: string; name: string }[]
  /** Store-only mounts (`bought === true` on TibiaWiki). */
  storeMountPickItems: { slug: string; name: string }[]
  questPickItems: { slug: string; name: string }[]
  /** Upgradable / featured item rows from TibiaWiki (`item` rarity metric). */
  featuredItemPickItems: { slug: string; name: string }[]
  /** Combined trade-outfit filter tint (male + female population %). */
  outfitTradeRarityPopulationPct?: Record<string, number>
  /** Item filter tint: population % with high-`levelrequired` boost (see `effectiveBazaarItemPopulationPctForTint`). */
  itemTradeRarityPopulationPct?: Record<string, number>
}

export function BazaarAdvancedFilters(props: BazaarAdvancedFiltersProps) {
  const t = useTranslations('bazaar')
  const tCat = useTranslations('bazaarCatalog')
  const {
    compact = false,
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
  } = props

  const density = compact ? ('compact' as const) : undefined
  const blockGap = compact ? 'space-y-3' : 'space-y-4'

  return (
    <>
      <AdvancedFilterSection
        title={t('groupStats')}
        hint={t('groupStatsHint')}
        density={density}
      >
        <div className={statsGrid}>
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor="bazaar-q">{t('charName')}</Label>
            <Input
              id="bazaar-q"
              placeholder={t('containsPlaceholder')}
              value={filters.q}
              onChange={(e) => setFilters((f) => ({ ...f, q: e.target.value }))}
            />
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor="bazaar-world">{t('world')}</Label>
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
              <SelectTrigger id="bazaar-world">
                <SelectValue placeholder={t('anyWorld')} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={BAZAAR_SELECT_NO_FILTER}>{t('anyWorld')}</SelectItem>
                {worldOptions.map((name) => (
                  <SelectItem key={name} value={name}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor="bazaar-vocation">{t('vocationField')}</Label>
            <Select
              value={filters.vocation === '' ? BAZAAR_SELECT_NO_FILTER : filters.vocation}
              onValueChange={(v) =>
                setFilters((f) => ({
                  ...f,
                  vocation: v === BAZAAR_SELECT_NO_FILTER ? '' : (v ?? ''),
                }))
              }
            >
              <SelectTrigger id="bazaar-vocation">
                <SelectValue placeholder={t('anyVocation')} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={BAZAAR_SELECT_NO_FILTER}>
                  {t('anyVocation')}
                </SelectItem>
                {bazaarVocationFilterOptions.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {t(`vocation.${o.value}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </AdvancedFilterSection>

      <AdvancedFilterSection
        title={t('groupProgress')}
        hint={t('groupProgressHint')}
        density={density}
      >
        <div className={blockGap}>
          <div className={metricsGrid}>
            <MinMaxFilter
              idPrefix="bazaar-level"
              minLabel={t('minLevel')}
              maxLabel={t('maxLevel')}
              minValue={filters.minLevel}
              maxValue={filters.maxLevel}
              onMinChange={(minLevel) => setFilters((f) => ({ ...f, minLevel }))}
              onMaxChange={(maxLevel) => setFilters((f) => ({ ...f, maxLevel }))}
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
            <div
              className={cn(
                'col-span-full flex min-w-0 flex-col',
                compact
                  ? 'gap-2 p-2 sm:gap-3 sm:p-3'
                  : 'gap-3 p-3',
              )}
            >
              <div className="flex min-w-0 flex-col gap-1.5">
                <Label htmlFor="bazaar-skill">{t('skillField')}</Label>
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
                  <SelectTrigger id="bazaar-skill">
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
              </div>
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
          <div className="flex min-w-0 flex-col gap-3 pt-1">
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor="bazaar-battleye">{t('battleyeWorld')}</Label>
              <Select
                value={filters.battleyeFilter}
                onValueChange={(v) =>
                  setFilters((f) => ({
                    ...f,
                    battleyeFilter: v as BazaarBattleyeFilter,
                  }))
                }
              >
                <SelectTrigger id="bazaar-battleye">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="any">{t('battleyeAny')}</SelectItem>
                  <SelectItem value="release">{t('battleyeRelease')}</SelectItem>
                  <SelectItem value="dated">{t('battleyeDated')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex min-w-0 flex-col gap-2">
              <span className="text-xs text-muted-foreground">{t('worldTransferType')}</span>
              <div className="flex flex-col gap-2">
                {BAZAAR_TRANSFER_TYPE_FILTERS.map((tt) => (
                  <div key={tt} className="flex items-center gap-2">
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
                            transferTypes: BAZAAR_TRANSFER_TYPE_FILTERS.filter((x) =>
                              next.has(x),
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
              </div>
            </div>
          </div>
        </div>
      </AdvancedFilterSection>

      <AdvancedFilterSection
        title={t('groupAccomplishments')}
        hint={t('groupAccomplishmentsHint')}
        density={density}
      >
        <div className={blockGap}>
          {!wikiCatalog ? (
            <p className="text-xs">
              {t('wikiMissing')}
            </p>
          ) : null}
          <div className={compendiumPairsGrid}>
            <div className={compendiumPairCell}>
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
            </div>
            <div className={compendiumPairCell}>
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
      </AdvancedFilterSection>

      <AdvancedFilterSection
        title={t('groupOutfits')}
        hint={t('groupOutfitsHint')}
        density={density}
      >
        <div className={blockGap}>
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
        </div>
      </AdvancedFilterSection>

      <AdvancedFilterSection
        title={t('groupMounts')}
        hint={t('groupMountsHint')}
        density={density}
      >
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
        </div>
      </AdvancedFilterSection>

      <AdvancedFilterSection
        title={t('groupQuests')}
        hint={t('groupQuestsHint')}
        density={density}
      >
        <div className={blockGap}>
          <BazaarCatalogMultiSelect
            className="min-w-0 max-w-full"
            id="bazaar-quests"
            label={t('questLines')}
            searchPlaceholder={tCat('searchPlaceholder')}
            emptyHint={tCat('emptyHint')}
            items={questPickItems}
            value={filters.questKeys}
            onChange={(questKeys) => setFilters((f) => ({ ...f, questKeys }))}
            rarityMetric="quest"
          />
        </div>
      </AdvancedFilterSection>

      <AdvancedFilterSection
        title={t('groupFeaturedItems')}
        hint={t('groupFeaturedItemsHint')}
        density={density}
      >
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
      </AdvancedFilterSection>
    </>
  )
}
