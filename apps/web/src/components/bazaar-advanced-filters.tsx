'use client'

import type { ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { BazaarCatalogMultiSelect } from '@/components/bazaar-catalog-multi-select'
import { MinMaxFilter } from '@/components/min-max-filter'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  bazaarSortFieldOptions,
  type BazaarListFilters,
  type BazaarSortDir,
  type BazaarSortField,
} from '@/lib/bazaar-auctions-query'
import { cn } from '@/lib/utils'
import {
  BAZAAR_SKILL_FILTER_KEYS,
  bazaarVocationFilterOptions,
} from '@tibiagram/shared'
import type { PublicWikiCatalog } from '@tibiagram/tibia-wiki'

const selectClassName = cn(
  'h-9 w-full min-w-0 rounded-sm border-2 border-input bg-card px-2.5 py-1 text-sm shadow-pixel',
  'outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50',
  'disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/40',
)

const metricsGrid = cn(
  'grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 [&>*]:min-w-0 sm:gap-4',
)
const statsGrid = cn(
  'grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-3 lg:grid-cols-3 [&>*]:min-w-0',
)
const compendiumPairsGrid = cn(
  'grid grid-cols-1 gap-4 xl:grid-cols-3 xl:gap-6 [&>*]:min-w-0',
)
const compendiumPairCell = cn(
  'flex min-w-0 flex-col gap-2 rounded-sm border border-border/60 bg-muted/10 p-2.5 sm:gap-3 sm:p-4',
)
const bidSortGrid = cn(
  'grid grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-2 lg:items-start [&>*]:min-w-0',
)

function AdvancedFilterSection(props: {
  title: string
  hint?: string
  children: ReactNode
  density?: 'default' | 'compact'
}) {
  return (
    <section
      className={cn(
        'space-y-2 rounded-sm border-2 border-border/80 bg-muted/15 sm:space-y-3',
        props.density === 'compact'
          ? 'px-2.5 py-2.5 sm:px-4 sm:py-4'
          : 'px-3 py-3 sm:px-4 sm:py-4',
      )}
    >
      <header className="space-y-0.5">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {props.title}
        </h2>
        {props.hint ? (
          <p className="text-xs text-muted-foreground/90">{props.hint}</p>
        ) : null}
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
            <select
              id="bazaar-sort-field"
              className={selectClassName}
              value={parsedSort.field}
              onChange={(e) =>
                onSortFieldChange(e.target.value as BazaarSortField)
              }
            >
              {bazaarSortFieldOptions.map((o) => (
                <option key={o.value} value={o.value}>
                  {t(`sortFields.${o.value}`)}
                </option>
              ))}
            </select>
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor="bazaar-sort-order">{t('order')}</Label>
            <select
              id="bazaar-sort-order"
              className={selectClassName}
              disabled={parsedSort.field === 'scraped'}
              value={parsedSort.order}
              onChange={(e) =>
                onSortOrderChange(e.target.value as BazaarSortDir)
              }
            >
              {sortOrderChoices.map((o) => (
                <option key={o.value} value={o.value}>
                  {t(`sortOrder.${parsedSort.field}.${o.value}`)}
                </option>
              ))}
            </select>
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
            <select
              id="bazaar-world"
              className={selectClassName}
              value={
                filters.world !== '' && worldNameSet.has(filters.world)
                  ? filters.world
                  : ''
              }
              onChange={(e) =>
                setFilters((f) => ({ ...f, world: e.target.value }))
              }
            >
              <option value="">{t('anyWorld')}</option>
              {worldOptions.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor="bazaar-vocation">{t('vocationField')}</Label>
            <select
              id="bazaar-vocation"
              className={selectClassName}
              value={filters.vocation}
              onChange={(e) =>
                setFilters((f) => ({ ...f, vocation: e.target.value }))
              }
            >
              <option value="">{t('anyVocation')}</option>
              {bazaarVocationFilterOptions.map((o) => (
                <option key={o.value} value={o.value}>
                  {t(`vocation.${o.value}`)}
                </option>
              ))}
            </select>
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
                'col-span-full flex min-w-0 flex-col rounded-sm border border-border/60 bg-muted/10',
                compact
                  ? 'gap-2 p-2 sm:gap-3 sm:p-3'
                  : 'gap-3 p-3',
                !filters.skillKey && 'opacity-90',
              )}
            >
              <div className="flex min-w-0 flex-col gap-1.5">
                <Label htmlFor="bazaar-skill">{t('skillField')}</Label>
                <select
                  id="bazaar-skill"
                  className={selectClassName}
                  value={filters.skillKey}
                  onChange={(e) => {
                    const v = e.target.value
                    setFilters((f) => ({
                      ...f,
                      skillKey: v,
                      minSkill: v ? f.minSkill : '',
                      maxSkill: v ? f.maxSkill : '',
                    }))
                  }}
                >
                  <option value="">{t('anySkill')}</option>
                  {BAZAAR_SKILL_FILTER_KEYS.map((k) => (
                    <option key={k} value={k}>
                      {t(`skillKeys.${k}`)}
                    </option>
                  ))}
                </select>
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
                className={!filters.skillKey ? 'opacity-60' : undefined}
                pairLayout="column"
                fieldBasis="w-full"
              />
            </div>
          </div>
          <div className="border-t border-border/50 pt-1">
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-4 rounded border-2 border-input"
                checked={filters.transferOnly}
                onChange={(e) =>
                  setFilters((f) => ({ ...f, transferOnly: e.target.checked }))
                }
              />
              <span>{t('transferAvailable')}</span>
            </label>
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
            <p className="text-xs text-amber-800 dark:text-amber-400">
              {t('wikiMissing', { command: t('wikiCommand') })}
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
