'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useRouter } from '@/i18n/navigation'
import { LONG_HTTP_REQUEST_TIMEOUT_MS } from '@tibiagram/shared'
import { api } from '@/lib/api'
import type { CompareCompendiumResponse } from '@/lib/compareTypes'
import type { PublicCharacter } from '@/lib/characterProfileTypes'
import { PageHeader } from '@/components/page-header'
import { CharacterSearchInput } from '@/components/character-search-input'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Input } from '@/components/ui/input'
import { AchievementSpoilerTooltip } from '@/components/achievement-spoiler-tooltip'
import { useTibiaWikiCatalog } from '@/components/tibia-wiki-catalog-provider'
import { formatPopulationPercent } from '@/lib/formatPopulationPct'
import { cn } from '@/lib/utils'
import { CompareSortableHead } from './compare-sortable-head'
import {
  compendiumEntryDisplayName,
  compareCreatureProgress,
  sortByLocale,
  type AchievementSortKey,
  type CompareTab,
  type HuntSortKey,
  type SortDir,
} from './compare-helpers'

function useCatalogLabels() {
  const catalog = useTibiaWikiCatalog()
  const bestiaryName = useMemo(() => {
    const m = new Map<string, string>()
    for (const b of catalog?.bestiary ?? []) m.set(b.slug, b.name)
    return (slug: string) => m.get(slug) ?? slug
  }, [catalog])
  const bosstiaryName = useMemo(() => {
    const m = new Map<string, string>()
    for (const b of catalog?.bosstiary ?? []) m.set(b.slug, b.name)
    return (slug: string) => m.get(slug) ?? slug
  }, [catalog])
  return { bestiaryName, bosstiaryName }
}

export function ComparePageInner() {
  const t = useTranslations('comparePage')
  const tc = useTranslations('charSearch')
  const router = useRouter()
  const searchParams = useSearchParams()
  const { bestiaryName, bosstiaryName } = useCatalogLabels()
  const [aId, setAId] = useState<string | null>(null)
  const [bId, setBId] = useState<string | null>(null)
  const [nameA, setNameA] = useState<string | null>(null)
  const [nameB, setNameB] = useState<string | null>(null)
  const [result, setResult] = useState<CompareCompendiumResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState<CompareTab>('achievements')
  const [filter, setFilter] = useState('')
  const [achievementSort, setAchievementSort] = useState<{
    column: AchievementSortKey
    direction: SortDir
  }>({ column: 'name', direction: 'asc' })
  const [bestiarySort, setBestiarySort] = useState<{
    column: HuntSortKey
    direction: SortDir
  }>({ column: 'name', direction: 'asc' })
  const [bosstiarySort, setBosstiarySort] = useState<{
    column: HuntSortKey
    direction: SortDir
  }>({ column: 'name', direction: 'asc' })

  /** Previous table order for stable tie-breaks when the primary sort key ties (sequential sorts compose like multi-sort). */
  const achievementSlugKeyRef = useRef<string>('')
  const achievementOrderRef = useRef<Map<string, number>>(new Map())
  const bestiarySlugKeyRef = useRef<string>('')
  const bestiaryOrderRef = useRef<Map<string, number>>(new Map())
  const bosstiarySlugKeyRef = useRef<string>('')
  const bosstiaryOrderRef = useRef<Map<string, number>>(new Map())

  useEffect(() => {
    const qa = searchParams.get('a')
    const qb = searchParams.get('b')
    if (qa) setAId(qa)
    if (qb) setBId(qb)
  }, [searchParams])

  const run = useCallback(async () => {
    if (!aId || !bId) return
    setError(null)
    const [cmp, ca, cb] = await Promise.all([
      api<CompareCompendiumResponse>(
        `/characters/${encodeURIComponent(aId)}/compare/${encodeURIComponent(bId)}`,
        { timeoutMs: LONG_HTTP_REQUEST_TIMEOUT_MS },
      ),
      api<PublicCharacter>(`/characters/${encodeURIComponent(aId)}`),
      api<PublicCharacter>(`/characters/${encodeURIComponent(bId)}`),
    ])
    if (cmp.error) {
      setError(cmp.error)
      setResult(null)
      setNameA(null)
      setNameB(null)
      return
    }
    setResult(cmp.data ?? null)
    setNameA(ca.data?.name ?? null)
    setNameB(cb.data?.name ?? null)
    router.replace(`/compare?a=${encodeURIComponent(aId)}&b=${encodeURIComponent(bId)}`, {
      scroll: false,
    })
  }, [aId, bId, router])

  useEffect(() => {
    setFilter('')
  }, [tab, result])

  useEffect(() => {
    if (!result) return
    setAchievementSort({ column: 'name', direction: 'asc' })
    setBestiarySort({ column: 'name', direction: 'asc' })
    setBosstiarySort({ column: 'name', direction: 'asc' })
  }, [result])

  const q = filter.trim().toLowerCase()

  const filteredAchievementRows = useMemo(() => {
    if (!result) return []
    return result.achievements.rows.filter((r) => {
      if (!q) return true
      const label = r.displayName.toLowerCase()
      return r.slug.toLowerCase().includes(q) || label.includes(q)
    })
  }, [result, q])

  const filteredBestiaryRows = useMemo(() => {
    if (!result) return []
    return result.bestiary.rows.filter((r) => {
      if (!q) return true
      const title = compendiumEntryDisplayName(
        r.slug,
        bestiaryName,
        r.displayNameA,
        r.displayNameB,
      ).toLowerCase()
      const da = (r.displayNameA ?? '').toLowerCase()
      const db = (r.displayNameB ?? '').toLowerCase()
      return (
        r.slug.toLowerCase().includes(q) ||
        title.includes(q) ||
        da.includes(q) ||
        db.includes(q)
      )
    })
  }, [result, q, bestiaryName])

  const filteredBosstiaryRows = useMemo(() => {
    if (!result) return []
    return result.bosstiary.rows.filter((r) => {
      if (!q) return true
      const title = compendiumEntryDisplayName(
        r.slug,
        bosstiaryName,
        r.displayNameA,
        r.displayNameB,
      ).toLowerCase()
      const da = (r.displayNameA ?? '').toLowerCase()
      const db = (r.displayNameB ?? '').toLowerCase()
      return (
        r.slug.toLowerCase().includes(q) ||
        title.includes(q) ||
        da.includes(q) ||
        db.includes(q)
      )
    })
  }, [result, q, bosstiaryName])

  const sortedAchievementRows = useMemo(() => {
    const rows = [...filteredAchievementRows]
    const slugKey = rows.map((r) => r.slug).join('\0')
    if (achievementSlugKeyRef.current !== slugKey) {
      achievementSlugKeyRef.current = slugKey
      achievementOrderRef.current = new Map(rows.map((r, i) => [r.slug, i]))
    }
    const tieSlug = (sa: string, sb: string) => {
      const ia = achievementOrderRef.current.get(sa)
      const ib = achievementOrderRef.current.get(sb)
      if (ia !== undefined && ib !== undefined && ia !== ib) return ia - ib
      return sortByLocale(sa, sb)
    }
    const { column, direction } = achievementSort
    const mul = direction === 'asc' ? 1 : -1
    rows.sort((ra, rb) => {
      let cmp = 0
      switch (column) {
        case 'name':
          cmp = sortByLocale(ra.displayName, rb.displayName)
          break
        case 'onA':
          cmp = +ra.onA - +rb.onA
          break
        case 'onB':
          cmp = +ra.onB - +rb.onB
          break
        case 'populationPct':
          cmp = ra.populationPct - rb.populationPct
          break
        default:
          break
      }
      if (cmp !== 0) return cmp * mul
      return tieSlug(ra.slug, rb.slug)
    })
    achievementOrderRef.current = new Map(rows.map((r, i) => [r.slug, i]))
    return rows
  }, [filteredAchievementRows, achievementSort])

  const sortedBestiaryRows = useMemo(() => {
    const rows = [...filteredBestiaryRows]
    const slugKey = rows.map((r) => r.slug).join('\0')
    if (bestiarySlugKeyRef.current !== slugKey) {
      bestiarySlugKeyRef.current = slugKey
      bestiaryOrderRef.current = new Map(rows.map((r, i) => [r.slug, i]))
    }
    const tieSlug = (sa: string, sb: string) => {
      const ia = bestiaryOrderRef.current.get(sa)
      const ib = bestiaryOrderRef.current.get(sb)
      if (ia !== undefined && ib !== undefined && ia !== ib) return ia - ib
      return sortByLocale(sa, sb)
    }
    const { column, direction } = bestiarySort
    const mul = direction === 'asc' ? 1 : -1
    rows.sort((ra, rb) => {
      let cmp = 0
      switch (column) {
        case 'name':
          cmp = sortByLocale(
            compendiumEntryDisplayName(ra.slug, bestiaryName, ra.displayNameA, ra.displayNameB),
            compendiumEntryDisplayName(rb.slug, bestiaryName, rb.displayNameA, rb.displayNameB),
          )
          break
        case 'sideA':
          cmp = compareCreatureProgress(ra.a, rb.a)
          break
        case 'sideB':
          cmp = compareCreatureProgress(ra.b, rb.b)
          break
        case 'populationPct':
          cmp = ra.populationPct - rb.populationPct
          break
        default:
          break
      }
      if (cmp !== 0) return cmp * mul
      return tieSlug(ra.slug, rb.slug)
    })
    bestiaryOrderRef.current = new Map(rows.map((r, i) => [r.slug, i]))
    return rows
  }, [filteredBestiaryRows, bestiarySort, bestiaryName])

  const sortedBosstiaryRows = useMemo(() => {
    const rows = [...filteredBosstiaryRows]
    const slugKey = rows.map((r) => r.slug).join('\0')
    if (bosstiarySlugKeyRef.current !== slugKey) {
      bosstiarySlugKeyRef.current = slugKey
      bosstiaryOrderRef.current = new Map(rows.map((r, i) => [r.slug, i]))
    }
    const tieSlug = (sa: string, sb: string) => {
      const ia = bosstiaryOrderRef.current.get(sa)
      const ib = bosstiaryOrderRef.current.get(sb)
      if (ia !== undefined && ib !== undefined && ia !== ib) return ia - ib
      return sortByLocale(sa, sb)
    }
    const { column, direction } = bosstiarySort
    const mul = direction === 'asc' ? 1 : -1
    rows.sort((ra, rb) => {
      let cmp = 0
      switch (column) {
        case 'name':
          cmp = sortByLocale(
            compendiumEntryDisplayName(ra.slug, bosstiaryName, ra.displayNameA, ra.displayNameB),
            compendiumEntryDisplayName(rb.slug, bosstiaryName, rb.displayNameA, rb.displayNameB),
          )
          break
        case 'sideA':
          cmp = compareCreatureProgress(ra.a, rb.a)
          break
        case 'sideB':
          cmp = compareCreatureProgress(ra.b, rb.b)
          break
        case 'populationPct':
          cmp = ra.populationPct - rb.populationPct
          break
        default:
          break
      }
      if (cmp !== 0) return cmp * mul
      return tieSlug(ra.slug, rb.slug)
    })
    bosstiaryOrderRef.current = new Map(rows.map((r, i) => [r.slug, i]))
    return rows
  }, [filteredBosstiaryRows, bosstiarySort, bosstiaryName])

  const toggleAchievementSort = useCallback((key: AchievementSortKey) => {
    setAchievementSort((p) =>
      p.column !== key
        ? { column: key, direction: 'asc' }
        : { column: key, direction: p.direction === 'asc' ? 'desc' : 'asc' },
    )
  }, [])

  const toggleBestiarySort = useCallback((key: HuntSortKey) => {
    setBestiarySort((p) =>
      p.column !== key
        ? { column: key, direction: 'asc' }
        : { column: key, direction: p.direction === 'asc' ? 'desc' : 'asc' },
    )
  }, [])

  const toggleBosstiarySort = useCallback((key: HuntSortKey) => {
    setBosstiarySort((p) =>
      p.column !== key
        ? { column: key, direction: 'asc' }
        : { column: key, direction: p.direction === 'asc' ? 'desc' : 'asc' },
    )
  }, [])

  const labelA = nameA ?? t('labelA')
  const labelB = nameB ?? t('labelB')

  return (
    <div className="mx-auto w-full max-w-screen-2xl space-y-8 md:space-y-10">
      <PageHeader
        eyebrow={t('eyebrow')}
        title={t('title')}
        description={t('description')}
      />

      <Card className="relative z-30 overflow-visible">
        <CardHeader>
          <CardTitle className="text-xl font-bold">{t('cardTitle')}</CardTitle>
          <CardDescription>{t('cardDescription')}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4 lg:flex-row lg:items-end">
          <div className="grid min-w-0 flex-1 gap-4 sm:grid-cols-2">
            <CharacterSearchInput
              label={t('labelA')}
              valueId={aId}
              onValueIdChange={setAId}
              placeholder={tc('placeholder')}
            />
            <CharacterSearchInput
              label={t('labelB')}
              valueId={bId}
              onValueIdChange={setBId}
              placeholder={tc('placeholder')}
            />
          </div>
          <Button
            type="button"
            onClick={() => void run()}
            disabled={!aId || !bId}
            size="lg"
            className="shrink-0 w-full lg:w-auto"
          >
            {t('compare')}
          </Button>
        </CardContent>
      </Card>

      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      {result ? (
        <div className="space-y-4">
          <div className="fan-surface rounded-xl border border-border/60 bg-card/40 p-4 md:p-5">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {t('versus')}
                </p>
                <p className="mt-1 text-lg font-bold tracking-tight text-foreground md:text-xl">
                  <span className="text-primary">{labelA}</span>
                  <span className="mx-2 text-muted-foreground">{t('vs')}</span>
                  <span className="text-primary">{labelB}</span>
                </p>
                <p className="mt-2 max-w-prose text-sm text-muted-foreground">{t('populationFooter')}</p>
              </div>
              <div className="text-sm text-muted-foreground">
                {t('totalProfiles', { count: result.totalCharacters.toLocaleString() })}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div
              className="inline-flex flex-wrap gap-1 rounded-lg border border-border/80 bg-muted/30 p-1"
              role="tablist"
            >
              {(
                [
                  ['achievements', t('tabAchievements')],
                  ['bestiary', t('tabBestiary')],
                  ['bosstiary', t('tabBosstiary')],
                ] as const
              ).map(([key, lab]) => (
                <Button
                  key={key}
                  type="button"
                  role="tab"
                  variant={tab === key ? 'default' : 'ghost'}
                  size="sm"
                  className={cn(tab === key && 'shadow-sm')}
                  onClick={() => setTab(key)}
                >
                  {lab}
                </Button>
              ))}
            </div>
            <Input
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder={t('filterPlaceholder')}
              className="max-w-md"
              aria-label={t('filterPlaceholder')}
            />
          </div>

          {tab === 'achievements' ? (
            <Card className="overflow-hidden border-border/80 shadow-sm">
              <CardHeader className="border-b border-border/60 pb-3">
                <CardTitle className="text-base">{t('tabAchievements')}</CardTitle>
                <CardDescription>
                  {t('tabSummary', {
                    a: result.achievements.totalA.toLocaleString(),
                    b: result.achievements.totalB.toLocaleString(),
                    both: result.achievements.both.length.toLocaleString(),
                  })}
                </CardDescription>
              </CardHeader>
              <div className="w-full overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <CompareSortableHead
                        column="name"
                        sortKey={achievementSort.column}
                        direction={achievementSort.direction}
                        onSort={toggleAchievementSort}
                        label={t('colName')}
                        className="min-w-[12rem]"
                      />
                      <CompareSortableHead
                        column="onA"
                        sortKey={achievementSort.column}
                        direction={achievementSort.direction}
                        onSort={toggleAchievementSort}
                        label={labelA}
                        className="w-24"
                        align="center"
                      />
                      <CompareSortableHead
                        column="onB"
                        sortKey={achievementSort.column}
                        direction={achievementSort.direction}
                        onSort={toggleAchievementSort}
                        label={labelB}
                        className="w-24"
                        align="center"
                      />
                      <CompareSortableHead
                        column="populationPct"
                        sortKey={achievementSort.column}
                        direction={achievementSort.direction}
                        onSort={toggleAchievementSort}
                        label={t('colGlobalPct')}
                        className="w-28"
                        align="end"
                      />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sortedAchievementRows.map((r) => (
                      <TableRow key={r.slug}>
                        <TableCell>
                          <AchievementSpoilerTooltip
                            spoiler={r.spoiler}
                            triggerClassName="font-medium text-foreground border-muted-foreground/40"
                          >
                            <span className="font-medium text-foreground">{r.displayName}</span>
                          </AchievementSpoilerTooltip>
                        </TableCell>
                        <TableCell className="text-center text-lg">
                          {r.onA ? t('markYes') : t('markNo')}
                        </TableCell>
                        <TableCell className="text-center text-lg">
                          {r.onB ? t('markYes') : t('markNo')}
                        </TableCell>
                        <TableCell className="text-end tabular-nums text-muted-foreground">
                          {formatPopulationPercent(r.populationPct)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </Card>
          ) : null}

          {tab === 'bestiary' ? (
            <Card className="overflow-hidden border-border/80 shadow-sm">
              <CardHeader className="border-b border-border/60 pb-3">
                <CardTitle className="text-base">{t('tabBestiary')}</CardTitle>
                <CardDescription>
                  {t('tabSummary', {
                    a: result.bestiary.totalA.toLocaleString(),
                    b: result.bestiary.totalB.toLocaleString(),
                    both: result.bestiary.both.length.toLocaleString(),
                  })}
                </CardDescription>
              </CardHeader>
              <div className="w-full overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <CompareSortableHead
                        column="name"
                        sortKey={bestiarySort.column}
                        direction={bestiarySort.direction}
                        onSort={toggleBestiarySort}
                        label={t('colName')}
                        className="min-w-[10rem]"
                      />
                      <CompareSortableHead
                        column="sideA"
                        sortKey={bestiarySort.column}
                        direction={bestiarySort.direction}
                        onSort={toggleBestiarySort}
                        label={labelA}
                        className="min-w-[8rem]"
                      />
                      <CompareSortableHead
                        column="sideB"
                        sortKey={bestiarySort.column}
                        direction={bestiarySort.direction}
                        onSort={toggleBestiarySort}
                        label={labelB}
                        className="min-w-[8rem]"
                      />
                      <CompareSortableHead
                        column="populationPct"
                        sortKey={bestiarySort.column}
                        direction={bestiarySort.direction}
                        onSort={toggleBestiarySort}
                        label={t('colGlobalPct')}
                        className="w-28"
                        align="end"
                      />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sortedBestiaryRows.map((r) => (
                      <TableRow key={r.slug}>
                        <TableCell>
                          <span className="font-medium text-foreground">
                            {compendiumEntryDisplayName(
                              r.slug,
                              bestiaryName,
                              r.displayNameA,
                              r.displayNameB,
                            )}
                          </span>
                        </TableCell>
                        <TableCell className="text-sm">
                          {r.a ? (
                            <span>
                              {t('stepKills', {
                                step: r.a.step,
                                kills: r.a.kills.toLocaleString(),
                              })}
                              {r.a.masteryUnlocked ? ` · ${t('mastery')}` : ''}
                            </span>
                          ) : (
                            <span className="text-muted-foreground">{t('markDash')}</span>
                          )}
                        </TableCell>
                        <TableCell className="text-sm">
                          {r.b ? (
                            <span>
                              {t('stepKills', {
                                step: r.b.step,
                                kills: r.b.kills.toLocaleString(),
                              })}
                              {r.b.masteryUnlocked ? ` · ${t('mastery')}` : ''}
                            </span>
                          ) : (
                            <span className="text-muted-foreground">{t('markDash')}</span>
                          )}
                        </TableCell>
                        <TableCell className="text-end tabular-nums text-muted-foreground">
                          {formatPopulationPercent(r.populationPct)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </Card>
          ) : null}

          {tab === 'bosstiary' ? (
            <Card className="overflow-hidden border-border/80 shadow-sm">
              <CardHeader className="border-b border-border/60 pb-3">
                <CardTitle className="text-base">{t('tabBosstiary')}</CardTitle>
                <CardDescription>
                  {t('tabSummary', {
                    a: result.bosstiary.totalA.toLocaleString(),
                    b: result.bosstiary.totalB.toLocaleString(),
                    both: result.bosstiary.both.length.toLocaleString(),
                  })}
                </CardDescription>
              </CardHeader>
              <div className="w-full overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <CompareSortableHead
                        column="name"
                        sortKey={bosstiarySort.column}
                        direction={bosstiarySort.direction}
                        onSort={toggleBosstiarySort}
                        label={t('colName')}
                        className="min-w-[10rem]"
                      />
                      <CompareSortableHead
                        column="sideA"
                        sortKey={bosstiarySort.column}
                        direction={bosstiarySort.direction}
                        onSort={toggleBosstiarySort}
                        label={labelA}
                        className="min-w-[8rem]"
                      />
                      <CompareSortableHead
                        column="sideB"
                        sortKey={bosstiarySort.column}
                        direction={bosstiarySort.direction}
                        onSort={toggleBosstiarySort}
                        label={labelB}
                        className="min-w-[8rem]"
                      />
                      <CompareSortableHead
                        column="populationPct"
                        sortKey={bosstiarySort.column}
                        direction={bosstiarySort.direction}
                        onSort={toggleBosstiarySort}
                        label={t('colGlobalPct')}
                        className="w-28"
                        align="end"
                      />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sortedBosstiaryRows.map((r) => (
                      <TableRow key={r.slug}>
                        <TableCell>
                          <span className="font-medium text-foreground">
                            {compendiumEntryDisplayName(
                              r.slug,
                              bosstiaryName,
                              r.displayNameA,
                              r.displayNameB,
                            )}
                          </span>
                        </TableCell>
                        <TableCell className="text-sm">
                          {r.a ? (
                            t('stepKills', { step: r.a.step, kills: r.a.kills.toLocaleString() })
                          ) : (
                            <span className="text-muted-foreground">{t('markDash')}</span>
                          )}
                        </TableCell>
                        <TableCell className="text-sm">
                          {r.b ? (
                            t('stepKills', { step: r.b.step, kills: r.b.kills.toLocaleString() })
                          ) : (
                            <span className="text-muted-foreground">{t('markDash')}</span>
                          )}
                        </TableCell>
                        <TableCell className="text-end tabular-nums text-muted-foreground">
                          {formatPopulationPercent(r.populationPct)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </Card>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
