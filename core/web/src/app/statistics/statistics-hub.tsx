'use client'

import { useMemo, useState, useCallback } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { Link, usePathname, useRouter } from '@/i18n/navigation'
import {
  type BazaarVocationSlug,
  type PointStatMetric,
  POINT_STAT_METRICS,
  type PublicPointStatsDistributionResponse,
  type PublicPointStatsLeadersResponse,
  type PublicPointStatsSummary,
  type PublicRarityCatalogItems,
  RARITY_CURATED_DOMAINS,
  type BazaarCatalogDiscreteRarity,
  type RarityCatalogMetric,
  displayNameForRarityCatalogEntry,
  isBazaarVocationSlug,
} from '@tibia-true-face/shared'
import { AchievementSpoilerTooltip } from '@/components/achievement-spoiler-tooltip'
import { PageHeader } from '@/components/page-header'
import { useTibiaWikiCatalog } from '@/components/tibia-wiki-catalog-provider'
import { resolveAchievementCatalogEntryById } from '@tibia-true-face/shared/catalog/achievementCatalogLookup'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldTitle,
} from '@/components/ui/field'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import {
  buildStatisticsSearchParams,
  STATISTICS_LEADER_PAGE_SIZE,
  type StatisticsFocus,
} from './build-statistics-qs'
import { cn } from '@/lib/utils'

const ALL = 'all' as const

const tierBarClass: Record<string, string> = {
  mythic: 'bg-destructive/80',
  rare: 'bg-amber-500/85',
  uncommon: 'bg-emerald-600/80',
  common: 'bg-sky-600/80',
  floor: 'bg-muted-foreground/50',
}

export type StatisticsHubProps = {
  focus: StatisticsFocus
  filters: { worlds: string[]; vocations: BazaarVocationSlug[]; asOf: string; runId: string }
  query: {
    catalogDomain: RarityCatalogMetric
    stat: PointStatMetric
    world: string | null
    vocation: BazaarVocationSlug | null
    offset: number
  }
  rarityCatalogItems: PublicRarityCatalogItems | null
  pointStats: {
    summary: PublicPointStatsSummary
    leaders: PublicPointStatsLeadersResponse
    distribution: PublicPointStatsDistributionResponse
  } | null
}

function numOrDash(n: number | null | undefined, fmt: Intl.NumberFormat): string {
  if (n == null || !Number.isFinite(n)) return '—'
  return fmt.format(n)
}

function metricLabelKey(m: PointStatMetric) {
  return (
    {
      achievement: 'metric_achievement',
      hunting_task: 'metric_hunting_task',
      charm_total: 'metric_charm_total',
      boss: 'metric_boss',
      animus: 'metric_animus',
      gems: 'metric_gems',
    } as const
  )[m]
}

function rarityCatalogMetricLabelKey(m: RarityCatalogMetric) {
  return (
    {
      achievement: 'rarityCatalogMetric_achievement',
      bestiary: 'rarityCatalogMetric_bestiary',
      bosstiary: 'rarityCatalogMetric_bosstiary',
      quest: 'rarityCatalogMetric_quest',
      item: 'rarityCatalogMetric_item',
      outfit: 'rarityCatalogMetric_outfit',
      mount: 'rarityCatalogMetric_mount',
    } as const
  )[m]
}

function discreteRarityBadgeClass(b: BazaarCatalogDiscreteRarity): string {
  switch (b) {
    case 'mythic':
      return 'bg-destructive/15 text-destructive'
    case 'rare':
      return 'bg-amber-500/15 text-amber-800 dark:text-amber-400'
    case 'uncommon':
      return 'bg-emerald-600/15 text-emerald-800 dark:text-emerald-400'
    case 'wider':
      return 'bg-muted text-muted-foreground'
    default: {
      const _e: never = b
      return _e
    }
  }
}

function discreteRarityLabelKey(b: BazaarCatalogDiscreteRarity) {
  switch (b) {
    case 'mythic':
      return 'tier_mythic' as const
    case 'rare':
      return 'tier_rare' as const
    case 'uncommon':
      return 'tier_uncommon' as const
    case 'wider':
      return 'rarityBandWider' as const
    default: {
      const _e: never = b
      return _e
    }
  }
}

export function StatisticsHub({
  focus,
  filters,
  query,
  rarityCatalogItems,
  pointStats,
}: StatisticsHubProps) {
  const t = useTranslations('statisticsPage')
  const tBazaar = useTranslations('bazaar')
  const locale = useLocale()
  const fmt = useMemo(() => new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }), [locale])
  const fmtPct = useMemo(
    () =>
      new Intl.NumberFormat(locale, {
        maximumFractionDigits: 6,
        minimumFractionDigits: 0,
      }),
    [locale],
  )
  const fmtInt = useMemo(() => new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }), [locale])
  const router = useRouter()
  const pathname = usePathname()
  const [copied, setCopied] = useState(false)

  const summary = pointStats?.summary
  const leaders = pointStats?.leaders

  const asOfDate = new Date(filters.asOf)
  const asOfText = Number.isNaN(asOfDate.getTime())
    ? filters.asOf
    : asOfDate.toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })

  const pushStatisticsUrl = (patch: {
    focus?: StatisticsFocus
    catalogDomain?: RarityCatalogMetric
    stat?: PointStatMetric
    world?: string | null
    vocation?: BazaarVocationSlug | null
    offset?: number
  }) => {
    const focusN = patch.focus ?? focus
    const catalogDomainN = patch.catalogDomain ?? query.catalogDomain
    const statN = patch.stat ?? query.stat
    const worldN = patch.world !== undefined ? patch.world : query.world
    const vocationN = patch.vocation !== undefined ? patch.vocation : query.vocation
    let offsetN = patch.offset !== undefined ? patch.offset : query.offset

    if (patch.focus === 'catalog') {
      offsetN = 0
    }
    if (patch.catalogDomain != null && focusN === 'catalog') {
      offsetN = 0
    }
    if (patch.stat != null && focusN === 'points' && patch.offset === undefined) {
      offsetN = 0
    }
    if (patch.world !== undefined || patch.vocation !== undefined) {
      if (patch.offset === undefined) offsetN = 0
    }

    router.push(
      `${pathname}?${buildStatisticsSearchParams({
        focus: focusN,
        catalogDomain: catalogDomainN,
        stat: statN,
        world: worldN,
        vocation: vocationN,
        offset: offsetN,
      })}`,
    )
  }

  const copyPageUrl = () => {
    if (typeof window === 'undefined') return
    void navigator.clipboard.writeText(window.location.href).then(() => {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    })
  }

  const currentStatRow = summary?.stats.find((s) => s.key === query.stat)
  const metricTitle = t(metricLabelKey(query.stat))
  const limit = STATISTICS_LEADER_PAGE_SIZE
  const leaderTotal = leaders?.total ?? 0
  const leaderRows = leaders?.rows ?? []
  const pageIndex = Math.floor(query.offset / limit)
  const from = leaderTotal === 0 ? 0 : query.offset + 1
  const to = Math.min(query.offset + leaderRows.length, leaderTotal)
  const totalPages = Math.max(1, Math.ceil(leaderTotal / limit))

  const scrollToTop = () => {
    document.getElementById('statistics-page-top')?.scrollIntoView({ behavior: 'smooth' })
  }

  const wiki = useTibiaWikiCatalog()
  const catalogDisplayName = useCallback(
    (slug: string) => displayNameForRarityCatalogEntry(query.catalogDomain, slug, wiki),
    [query.catalogDomain, wiki],
  )

  const catalogRows =
    rarityCatalogItems != null ? rarityCatalogItems.byMetric[query.catalogDomain] : []

  return (
    <div id="statistics-page-top" className="space-y-8 scroll-mt-24">
      <PageHeader
        eyebrow={t('eyebrow')}
        title={t('title')}
        description={focus === 'points' ? t('purpose') : t('purposeCatalog')}
      >
        <FieldGroup className="max-w-xs items-end gap-2 text-right font-sans text-sm">
          {focus === 'points' && summary != null ? (
            <FieldDescription className="text-right">
              {t('asOfLine', { asOf: asOfText, n: fmtInt.format(summary.cohortCount) })}
            </FieldDescription>
          ) : focus === 'catalog' && rarityCatalogItems != null ? (
            <FieldDescription className="text-right">
              {t('catalogAsOfLine', { n: fmtInt.format(rarityCatalogItems.totalCharacters) })}
            </FieldDescription>
          ) : null}
          {focus === 'points' ? (
            <FieldDescription className="text-right text-xs">{t('scheduleNote')}</FieldDescription>
          ) : (
            <FieldDescription className="text-right text-xs">{t('scheduleNoteCatalog')}</FieldDescription>
          )}
          <Button type="button" variant="outline" size="sm" className="w-full shrink-0 sm:w-auto" onClick={copyPageUrl}>
            {copied ? t('copyUrlDone') : t('copyUrl')}
          </Button>
        </FieldGroup>
      </PageHeader>

      <div className="space-y-6">
        <FieldGroup className="gap-2">
          <FieldTitle className="font-sans text-xs font-bold uppercase tracking-wide text-muted-foreground">
            {t('statisticsRowCatalogTitle')}
          </FieldTitle>
          <ToggleGroup
            type="single"
            variant="outline"
            className="flex w-full flex-wrap justify-start gap-2"
            value={focus === 'catalog' ? query.catalogDomain : ''}
            onValueChange={(v) => {
              if (v && RARITY_CURATED_DOMAINS.includes(v as RarityCatalogMetric)) {
                pushStatisticsUrl({ focus: 'catalog', catalogDomain: v as RarityCatalogMetric })
              }
            }}
          >
            {RARITY_CURATED_DOMAINS.map((m) => (
              <ToggleGroupItem
                key={m}
                value={m}
                aria-label={t(rarityCatalogMetricLabelKey(m))}
                className={cn(
                  'min-w-0 flex-none px-3 py-2 font-sans text-xs font-bold uppercase tracking-wide data-[state=on]:border-primary data-[state=on]:bg-primary/5',
                )}
              >
                {t(rarityCatalogMetricLabelKey(m))}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </FieldGroup>

        <FieldGroup className="gap-2">
          <FieldTitle className="font-sans text-xs font-bold uppercase tracking-wide text-muted-foreground">
            {t('statisticsRowPointsTitle')}
          </FieldTitle>
          <ToggleGroup
            type="single"
            variant="outline"
            className="flex w-full flex-wrap justify-start gap-2"
            value={focus === 'points' ? query.stat : ''}
            onValueChange={(v) => {
              if (v && POINT_STAT_METRICS.includes(v as PointStatMetric)) {
                pushStatisticsUrl({ focus: 'points', stat: v as PointStatMetric })
              }
            }}
          >
            {POINT_STAT_METRICS.map((m) => (
              <ToggleGroupItem
                key={m}
                value={m}
                aria-label={t(metricLabelKey(m))}
                className={cn(
                  'min-w-0 flex-none px-3 py-2 font-sans text-xs font-bold uppercase tracking-wide data-[state=on]:border-primary data-[state=on]:bg-primary/5',
                )}
              >
                {t(metricLabelKey(m))}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </FieldGroup>
      </div>

      {focus === 'catalog' ? (
        <>
          {rarityCatalogItems != null ? (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="font-sans text-lg">{t(rarityCatalogMetricLabelKey(query.catalogDomain))}</CardTitle>
                <FieldDescription>{t('rarityCatalogDescription')}</FieldDescription>
                <FieldDescription className="text-xs">{t('rarityCatalogItemsHint')}</FieldDescription>
              </CardHeader>
              <CardContent className="space-y-3 pt-0">
                <p className="text-xs text-muted-foreground">
                  {t('rarityCatalogFooter', {
                    totalSlugs: fmtInt.format(catalogRows.length),
                    characters: fmtInt.format(rarityCatalogItems.totalCharacters),
                  })}
                </p>
                {catalogRows.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{t('rarityCatalogItemsEmptyMetric')}</p>
                ) : (
                  <div className="max-h-[min(70vh,640px)] overflow-auto rounded-md border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead scope="col">{t('rarityCatalogColName')}</TableHead>
                          <TableHead scope="col" className="text-right tabular-nums">
                            {t('rarityCatalogColPopulationPct')}
                          </TableHead>
                          <TableHead scope="col">{t('rarityCatalogColRarity')}</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {catalogRows.map((row) => {
                          const label = row.name ?? catalogDisplayName(row.slug)
                          const nameContent = (
                            <span className="font-medium leading-snug">{label}</span>
                          )
                          return (
                            <TableRow key={`${query.catalogDomain}:${row.slug}`}>
                              <TableCell className="max-w-[min(28rem,55vw)]">
                                {query.catalogDomain === 'achievement' ? (
                                  <AchievementSpoilerTooltip
                                    spoiler={
                                      resolveAchievementCatalogEntryById(wiki, row.slug)?.spoiler
                                    }
                                    triggerClassName="font-medium text-foreground border-muted-foreground/40"
                                  >
                                    {nameContent}
                                  </AchievementSpoilerTooltip>
                                ) : (
                                  nameContent
                                )}
                              </TableCell>
                              <TableCell className="text-right tabular-nums">
                                {fmtPct.format(row.populationPct)}%
                              </TableCell>
                              <TableCell>
                                <span
                                  className={cn(
                                    'inline-flex rounded px-2 py-0.5 text-xs font-medium',
                                    discreteRarityBadgeClass(row.band),
                                  )}
                                >
                                  {t(discreteRarityLabelKey(row.band))}
                                </span>
                              </TableCell>
                            </TableRow>
                          )
                        })}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardContent className="py-6">
                <p className="text-sm text-muted-foreground">{t('rarityCatalogItemsLoadError')}</p>
              </CardContent>
            </Card>
          )}
        </>
      ) : pointStats != null ? (
        <>
          <Card className="gap-0 px-3 py-0 sm:gap-0 sm:px-4">
            <Accordion type="single" collapsible className="w-full">
              <AccordionItem value="methodology">
                <AccordionTrigger className="py-4 font-bold">{t('methodologyTitle')}</AccordionTrigger>
                <AccordionContent>
                  <ul className="space-y-2 text-sm leading-relaxed text-muted-foreground">
                    <li className="leading-relaxed">• {t('methodologyB1')}</li>
                    <li className="leading-relaxed">• {t('methodologyB2')}</li>
                    <li className="leading-relaxed">• {t('methodologyB3')}</li>
                  </ul>
                </AccordionContent>
              </AccordionItem>
            </Accordion>
          </Card>

          <FieldGroup className="grid gap-4 lg:grid-cols-3">
            <Field orientation="vertical" className="gap-2 font-sans lg:col-span-1">
              <FieldLabel className="text-xs font-bold uppercase text-muted-foreground" htmlFor="statistics-filter-world">
                {t('filterWorld')}
              </FieldLabel>
              <Select
                value={query.world ?? ALL}
                onValueChange={(v) => pushStatisticsUrl({ world: v === ALL ? null : v })}
              >
                <SelectTrigger id="statistics-filter-world" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>{t('all')}</SelectItem>
                  {filters.worlds.map((w) => (
                    <SelectItem key={w} value={w}>
                      {w}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field orientation="vertical" className="gap-2 font-sans lg:col-span-1">
              <FieldLabel className="text-xs font-bold uppercase text-muted-foreground" htmlFor="statistics-filter-vocation">
                {t('filterVocation')}
              </FieldLabel>
              <Select
                value={query.vocation ?? ALL}
                onValueChange={(v) =>
                  pushStatisticsUrl({
                    vocation: v === ALL ? null : isBazaarVocationSlug(v) ? v : null,
                  })
                }
              >
                <SelectTrigger id="statistics-filter-vocation" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>{t('all')}</SelectItem>
                  {filters.vocations.map((v) => (
                    <SelectItem key={v} value={v}>
                      {tBazaar(`vocation.${v}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </FieldGroup>

          {currentStatRow ? (
            <Card>
              <CardHeader>
                <CardTitle className="font-sans text-lg">{t('overview')}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 font-sans text-sm">
                <FieldDescription>
                  {t('nWithData', { n: fmtInt.format(currentStatRow.nNonNull) })} —{' '}
                  {t('range', { min: numOrDash(currentStatRow.min, fmtInt), max: numOrDash(currentStatRow.max, fmtInt) })}
                </FieldDescription>
                <FieldDescription>
                  {t('percentiles', {
                    p25: numOrDash(currentStatRow.p25, fmt),
                    p50: numOrDash(currentStatRow.p50, fmt),
                    p75: numOrDash(currentStatRow.p75, fmt),
                    p90: numOrDash(currentStatRow.p90, fmt),
                  })}
                </FieldDescription>
              </CardContent>
            </Card>
          ) : null}

          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="min-h-[240px] lg:col-span-1">
              <CardHeader>
                <CardTitle className="font-sans text-lg" id="distribution-heading">
                  {t('distribution')}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <Histogram
                  labelledById="distribution-heading"
                  bucketSummary={t('histogramBuckets', {
                    n: pointStats.distribution.buckets.length,
                    count: fmtInt.format(pointStats.distribution.nNonNull),
                  })}
                  buckets={pointStats.distribution.buckets}
                  n={pointStats.distribution.nNonNull}
                  intl={fmtInt}
                  fmt={fmt}
                  metricTitle={metricTitle}
                  tHistogramAria={({
                    metric,
                    count,
                    lo,
                    hi,
                  }: {
                    metric: string
                    count: string
                    lo: string
                    hi: string
                  }) => t('histogramAria', { metric, count, lo, hi })}
                />
              </CardContent>
            </Card>

            <Card className="min-h-[240px] lg:col-span-1">
              <CardContent className="pt-2">
                <Accordion type="single" collapsible className="w-full">
                  <AccordionItem value="tierLegend">
                    <AccordionTrigger className="py-4 font-bold">{t('legendAccordionTitle')}</AccordionTrigger>
                    <AccordionContent>
                      <FieldGroup className="space-y-3 font-sans text-sm">
                        <FieldDescription>{t('helpLine')}</FieldDescription>
                        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {(['mythic', 'rare', 'uncommon', 'common', 'floor'] as const).map((tier) => (
                            <li key={tier} className="flex items-center gap-2">
                              <span className={cn('h-3 w-6 rounded-sm', tierBarClass[tier] ?? 'bg-border')} />
                              {t(`tier_${tier}` as 'tier_mythic')}
                            </li>
                          ))}
                        </ul>
                      </FieldGroup>
                    </AccordionContent>
                  </AccordionItem>
                </Accordion>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="font-sans text-lg">{t('leaderboard')}</CardTitle>
            </CardHeader>
            <CardContent>
              {leaderRows.length === 0 ? (
                <FieldDescription className="font-sans">{t('emptyLeaders')}</FieldDescription>
              ) : (
                <Card size="sm" className="gap-0 overflow-hidden py-0">
                  <ScrollArea className="h-[min(28rem,calc(100vh-12rem))] touch-pan-y">
                    <Table className="min-w-[28rem] border-collapse font-sans text-sm">
                      <TableCaption className="sr-only mt-0">{t('leaderboard')}</TableCaption>
                      <TableHeader className="sticky top-0 z-10 bg-card shadow-[0_1px_0_rgb(0,0,0,0.08)] dark:shadow-[0_1px_0_rgb(255,255,255,0.06)]">
                        <TableRow className="border-b-2 border-border hover:bg-transparent">
                          <TableHead className="py-2 pr-3 text-left font-bold text-muted-foreground">
                            {t('colRank')}
                          </TableHead>
                          <TableHead className="py-2 pr-3 text-left font-bold text-muted-foreground">
                            {t('colName')}
                          </TableHead>
                          <TableHead className="py-2 pr-3 text-left font-bold text-muted-foreground">
                            {t('colWorld')}
                          </TableHead>
                          <TableHead className="py-2 pr-3 text-right font-bold text-muted-foreground">
                            {t('colValue')}
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {leaderRows.map((row, i) => (
                          <TableRow
                            key={`${pointStats.leaders.runId}-${query.offset + i}`}
                            className="border-b border-border/60 hover:bg-transparent"
                          >
                            <TableCell className="py-2 pr-3 tabular-nums text-muted-foreground">
                              {row.rank}
                            </TableCell>
                            <TableCell className="py-2 pr-3">
                              {row.name ? (
                                row.characterId != null && row.characterId !== '' ? (
                                  <Link
                                    className="font-medium text-primary underline-offset-2 hover:underline"
                                    href={`/characters/${row.characterId}`}
                                  >
                                    {row.name}
                                  </Link>
                                ) : (
                                  <span className="font-medium">{row.name}</span>
                                )
                              ) : (
                                <span>—</span>
                              )}
                            </TableCell>
                            <TableCell className="py-2 pr-3 text-muted-foreground">{row.world ?? '—'}</TableCell>
                            <TableCell className="py-2 pr-3 text-right tabular-nums">
                              {row.value == null ? '—' : fmtInt.format(row.value)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </ScrollArea>
                </Card>
              )}

              <div className="mt-4 space-y-4">
                <Separator />
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <FieldDescription className="font-sans">
                    {t('pageStatus', { from, to, total: fmtInt.format(leaderTotal) })}
                  </FieldDescription>
                  <FieldGroup className="flex flex-row flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={query.offset <= 0}
                      onClick={() => pushStatisticsUrl({ offset: Math.max(0, query.offset - limit) })}
                    >
                      {t('prev')}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={query.offset + limit >= leaderTotal}
                      onClick={() => pushStatisticsUrl({ offset: query.offset + limit })}
                    >
                      {t('next')}
                    </Button>
                    <span className="self-center font-sans text-xs text-muted-foreground">
                      {pageIndex + 1} / {totalPages}
                    </span>
                    <Button type="button" variant="ghost" size="sm" onClick={scrollToTop} className="text-muted-foreground">
                      {t('jumpToTop')}
                    </Button>
                  </FieldGroup>
                </div>
              </div>
            </CardContent>
          </Card>
        </>
      ) : (
        <Card>
          <CardContent className="py-6">
            <p className="text-sm text-muted-foreground">{t('pointsStatsLoadError')}</p>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

function parseHistogramBucketCount(raw: unknown): number {
  if (raw == null) return 0
  if (typeof raw === 'number' && Number.isFinite(raw)) return Math.max(0, Math.round(raw))
  if (typeof raw === 'bigint') return Number(raw)
  const n = Number(raw)
  return Number.isFinite(n) ? Math.max(0, Math.round(n)) : 0
}

function Histogram({
  labelledById,
  bucketSummary,
  buckets,
  n,
  intl,
  fmt,
  metricTitle,
  tHistogramAria,
}: {
  labelledById: string
  bucketSummary: string
  buckets: PublicPointStatsDistributionResponse['buckets']
  n: number
  intl: Intl.NumberFormat
  fmt: Intl.NumberFormat
  metricTitle: string
  tHistogramAria: (p: {
    metric: string
    count: string
    lo: string
    hi: string
  }) => string
}) {
  const tHist = useTranslations('statisticsPage')
  const locale = useLocale()
  const pctFmt = useMemo(
    () => new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 }),
    [locale],
  )
  const normalized = useMemo(
    () =>
      buckets.map((b, i) => ({
        cnt: parseHistogramBucketCount(b.count),
        lo: b.lo,
        hi: b.hi,
        i,
      })),
    [buckets],
  )

  const maxCount = useMemo(
    () => normalized.reduce((m, b) => (b.cnt > m ? b.cnt : m), 0),
    [normalized],
  )

  const sumBuckets = useMemo(() => normalized.reduce((s, b) => s + b.cnt, 0), [normalized])

  const rows = useMemo(
    () =>
      normalized.map((b) => {
        const lo = b.lo ?? b.hi
        const hi = b.hi ?? b.lo
        const edgeLabel =
          lo != null && hi != null && Number.isFinite(lo) && Number.isFinite(hi)
            ? `${fmt.format(lo)}–${fmt.format(hi)}`
            : `bucket ${b.i + 1}`
        const pctShare = sumBuckets > 0 ? pctFmt.format(b.cnt / sumBuckets) : '—'
        const pctWidth =
          maxCount > 0 && b.cnt > 0 ? Math.min(100, (b.cnt / maxCount) * 100) : 0
        return { ...b, edgeLabel, pctShare, pctWidth }
      }),
    [normalized, fmt, maxCount, sumBuckets, pctFmt],
  )

  const { loDisplay, hiDisplay } = useMemo(() => {
    if (normalized.length === 0) return { loDisplay: '—', hiDisplay: '—' }
    let minLo = Infinity
    let maxHi = -Infinity
    for (const b of normalized) {
      const lo = b.lo ?? b.hi
      const hi = b.hi ?? b.lo
      if (lo == null || hi == null || !Number.isFinite(lo) || !Number.isFinite(hi) || lo > hi)
        continue
      minLo = Math.min(minLo, lo)
      maxHi = Math.max(maxHi, hi)
    }
    if (minLo === Infinity)
      return { loDisplay: '—', hiDisplay: '—' }
    return {
      loDisplay: fmt.format(minLo),
      hiDisplay: fmt.format(maxHi),
    }
  }, [normalized, fmt])

  if (buckets.length === 0 || n === 0) {
    return <FieldDescription className="font-sans">—</FieldDescription>
  }

  const ariaSummary = tHistogramAria({
    metric: metricTitle,
    count: intl.format(n),
    lo: loDisplay,
    hi: hiDisplay,
  })

  return (
    <figure className="space-y-2" aria-labelledby={labelledById}>
      <FieldDescription className="text-xs font-sans">{bucketSummary}</FieldDescription>
      {sumBuckets === 0 && n > 0 ? (
        <FieldDescription className="text-xs text-amber-700 dark:text-amber-400">
          {tHist('histogramBucketsMismatch')}
        </FieldDescription>
      ) : null}
      <Card size="sm" className="gap-0 overflow-hidden border-border/70 py-0 touch-pan-y">
        <ScrollArea className="h-[min(52dvh,28rem)]">
          <Table className="min-w-[20rem] border-collapse font-sans text-xs">
            <TableCaption id="histogram-bucket-caption" className="sr-only mt-0">
              {ariaSummary}
            </TableCaption>
            <TableHeader className="sticky top-0 z-1 border-b border-border bg-card font-semibold uppercase tracking-wide text-[0.65rem] text-muted-foreground">
              <TableRow className="border-0 hover:bg-transparent">
                <TableHead className="h-auto bg-card px-2 py-2.5 text-left font-semibold normal-case">
                  {tHist('histogramColRange')}
                </TableHead>
                <TableHead className="h-auto bg-card px-2 py-2.5 text-right font-semibold tabular-nums">
                  {tHist('histogramColCount')}
                </TableHead>
                <TableHead className="h-auto bg-card px-2 py-2.5 text-right font-semibold tabular-nums">
                  {tHist('histogramColShare')}
                </TableHead>
                <TableHead className="h-auto bg-card px-3 py-2.5 text-left font-normal normal-case tracking-normal">
                  <span className="sr-only">{tHist('histogramColBarSrOnly')}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="[&_tr:nth-child(even)]:bg-muted/15">
              {rows.map((r) => (
                <TableRow key={r.i} className="border-b border-border/60 align-middle hover:bg-transparent">
                  <TableHead
                    scope="row"
                    className="h-auto min-w-[6rem] max-w-[42%] px-2 py-2 text-left font-normal leading-snug wrap-break-word tabular-nums text-foreground"
                  >
                    {r.edgeLabel}
                  </TableHead>
                  <TableCell className="py-2 text-right font-semibold tabular-nums text-foreground">
                    {intl.format(r.cnt)}
                  </TableCell>
                  <TableCell className="py-2 text-right tabular-nums text-muted-foreground">{r.pctShare}</TableCell>
                  <TableCell className="min-w-[5.5rem] px-3 py-2 align-middle">
                    <div
                      className="relative h-[9px] w-full min-w-[4rem] overflow-hidden rounded-full bg-muted"
                      aria-hidden
                    >
                      <div
                        className={cn(
                          'h-full min-w-[2px] rounded-full',
                          r.cnt > 0 ? 'bg-primary/85 dark:bg-primary/65' : 'bg-transparent',
                        )}
                        style={{ width: `${r.pctWidth}%` }}
                      />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </ScrollArea>
      </Card>

      <FieldDescription className="flex justify-between px-0.5 font-mono text-[0.65rem] tabular-nums">
        <span>{loDisplay}</span>
        <span>{hiDisplay}</span>
      </FieldDescription>
    </figure>
  )
}
