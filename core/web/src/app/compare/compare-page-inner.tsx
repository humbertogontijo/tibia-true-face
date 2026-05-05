'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useRouter } from '@/i18n/navigation'
import { LONG_HTTP_REQUEST_TIMEOUT_MS, type AchievementCategory } from '@tibia-true-face/shared'
import { api } from '@/lib/api'
import type { CompareCompendiumResponse } from '@/lib/compareTypes'
import type { PublicCharacter } from '@/lib/characterProfileTypes'
import { PageHeader } from '@/components/page-header'
import { CharacterSearchInput } from '@/components/character-search-input'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  FieldDescription,
  FieldGroup,
  FieldTitle,
} from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { AchievementSpoilerTooltip } from '@/components/achievement-spoiler-tooltip'
import { useTibiaWikiCatalog } from '@/components/tibia-wiki-catalog-provider'
import { formatPopulationPercent } from '@/lib/formatPopulationPct'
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

const COMPARE_START_HERE_KEY = 'tibiaTrueFace:compareStartHereDismissed:v1'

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
  const [questSort, setQuestSort] = useState<{
    column: AchievementSortKey
    direction: SortDir
  }>({ column: 'name', direction: 'asc' })
  const [startHereVisible, setStartHereVisible] = useState(false)
  const [shareCopied, setShareCopied] = useState(false)

  /** Previous table order for stable tie-breaks when the primary sort key ties (sequential sorts compose like multi-sort). */
  const achievementSlugKeyRef = useRef<string>('')
  const achievementOrderRef = useRef<Map<string, number>>(new Map())
  const bestiarySlugKeyRef = useRef<string>('')
  const bestiaryOrderRef = useRef<Map<string, number>>(new Map())
  const bosstiarySlugKeyRef = useRef<string>('')
  const bosstiaryOrderRef = useRef<Map<string, number>>(new Map())
  const questSlugKeyRef = useRef<string>('')
  const questOrderRef = useRef<Map<string, number>>(new Map())

  const achievementCategoryLabel = useCallback(
    (c: AchievementCategory) => t(`achCat.${c}` as never),
    [t],
  )

  useEffect(() => {
    const qa = searchParams.get('a')
    const qb = searchParams.get('b')
    setAId(qa?.trim() ? qa : null)
    setBId(qb?.trim() ? qb : null)
  }, [searchParams])

  useEffect(() => {
    let show = true
    try {
      show = localStorage.getItem(COMPARE_START_HERE_KEY) !== '1'
    } catch {
      /* private mode */
    }
    setStartHereVisible(show)
  }, [])

  const run = useCallback(async () => {
    if (!aId) return
    setError(null)
    if (bId) {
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
    } else {
      const [cmp, ca] = await Promise.all([
        api<CompareCompendiumResponse>(`/characters/${encodeURIComponent(aId)}/compare`, {
          timeoutMs: LONG_HTTP_REQUEST_TIMEOUT_MS,
        }),
        api<PublicCharacter>(`/characters/${encodeURIComponent(aId)}`),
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
      setNameB(null)
      router.replace(`/compare?a=${encodeURIComponent(aId)}`, { scroll: false })
    }
  }, [aId, bId, router])

  useEffect(() => {
    setFilter('')
  }, [tab, result])

  useEffect(() => {
    if (!result) return
    if (result.mode === 'solo') {
      setAchievementSort({ column: 'populationPct', direction: 'desc' })
      setBestiarySort({ column: 'populationPct', direction: 'desc' })
      setBosstiarySort({ column: 'populationPct', direction: 'desc' })
      setQuestSort({ column: 'populationPct', direction: 'desc' })
    } else {
      setAchievementSort({ column: 'name', direction: 'asc' })
      setBestiarySort({ column: 'name', direction: 'asc' })
      setBosstiarySort({ column: 'name', direction: 'asc' })
      setQuestSort({ column: 'name', direction: 'asc' })
    }
  }, [result])

  const q = filter.trim().toLowerCase()

  const filteredAchievementRows = useMemo(() => {
    if (!result) return []
    return result.achievements.rows.filter((r) => {
      if (!q) return true
      const label = r.displayName.toLowerCase()
      const catLabel = achievementCategoryLabel(r.category).toLowerCase()
      return (
        r.slug.toLowerCase().includes(q) ||
        label.includes(q) ||
        catLabel.includes(q)
      )
    })
  }, [result, q, achievementCategoryLabel])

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

  const filteredQuestRows = useMemo(() => {
    if (!result) return []
    return result.quests.rows.filter((r) => {
      if (!q) return true
      const label = r.displayName.toLowerCase()
      return r.slug.toLowerCase().includes(q) || label.includes(q)
    })
  }, [result, q])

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
        case 'category':
          cmp = sortByLocale(
            achievementCategoryLabel(ra.category),
            achievementCategoryLabel(rb.category),
          )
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
  }, [filteredAchievementRows, achievementSort, achievementCategoryLabel])

  const sortedQuestRows = useMemo(() => {
    const rows = [...filteredQuestRows]
    const slugKey = rows.map((r) => r.slug).join('\0')
    if (questSlugKeyRef.current !== slugKey) {
      questSlugKeyRef.current = slugKey
      questOrderRef.current = new Map(rows.map((r, i) => [r.slug, i]))
    }
    const tieSlug = (sa: string, sb: string) => {
      const ia = questOrderRef.current.get(sa)
      const ib = questOrderRef.current.get(sb)
      if (ia !== undefined && ib !== undefined && ia !== ib) return ia - ib
      return sortByLocale(sa, sb)
    }
    const { column, direction } = questSort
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
    questOrderRef.current = new Map(rows.map((r, i) => [r.slug, i]))
    return rows
  }, [filteredQuestRows, questSort])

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

  const toggleQuestSort = useCallback((key: AchievementSortKey) => {
    setQuestSort((p) =>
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

  const copyCompareLink = useCallback(() => {
    if (typeof window === 'undefined') return
    void navigator.clipboard.writeText(window.location.href).then(() => {
      setShareCopied(true)
      window.setTimeout(() => setShareCopied(false), 2000)
    })
  }, [])

  const labelA = nameA ?? t('labelA')
  const labelB = nameB ?? t('labelB')
  const soloMode = result?.mode === 'solo'

  return (
    <div className="mx-auto w-full max-w-screen-2xl space-y-8 md:space-y-10">
      <PageHeader eyebrow={t('eyebrow')} title={t('title')} description={t('description')}>
        {aId ? (
          <Button type="button" variant="outline" size="sm" className="shrink-0" onClick={copyCompareLink}>
            {shareCopied ? t('copyShareLinkDone') : t('copyShareLink')}
          </Button>
        ) : null}
      </PageHeader>

      {startHereVisible ? (
        <Card className="border-2 border-dashed border-border bg-muted/15">
          <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <FieldGroup className="gap-1 text-sm">
              <FieldTitle className="text-sm font-semibold">{t('startHereTitle')}</FieldTitle>
              <FieldDescription>{t('startHereBody')}</FieldDescription>
            </FieldGroup>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="shrink-0"
              onClick={() => {
                try {
                  localStorage.setItem(COMPARE_START_HERE_KEY, '1')
                } catch {
                  /* ignore */
                }
                setStartHereVisible(false)
              }}
            >
              {t('startHereDismiss')}
            </Button>
          </CardContent>
        </Card>
      ) : null}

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
              label={t('labelBOptional')}
              valueId={bId}
              onValueIdChange={setBId}
              placeholder={tc('placeholder')}
            />
          </div>
          <Button
            type="button"
            onClick={() => void run()}
            disabled={!aId}
            size="lg"
            className="shrink-0 w-full lg:w-auto"
          >
            {bId ? t('compare') : t('compareCatalog')}
          </Button>
        </CardContent>
      </Card>

      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {result ? (
        <div className="space-y-4">
          <Card className="min-w-0 w-full gap-0 overflow-hidden py-0 sm:gap-0 sm:py-0">
            <CardContent className="p-4 md:p-5">
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <FieldGroup className="min-w-0 gap-0">
                  <FieldTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    {soloMode ? t('catalogTitle') : t('versus')}
                  </FieldTitle>
                  <div className="mt-1 text-lg font-bold tracking-tight text-foreground md:text-xl">
                    {soloMode ? (
                      <span className="text-primary">{labelA}</span>
                    ) : (
                      <>
                        <span className="text-primary">{labelA}</span>
                        <span className="mx-2 text-muted-foreground">{t('vs')}</span>
                        <span className="text-primary">{labelB}</span>
                      </>
                    )}
                  </div>
                  <FieldDescription className="mt-2 max-w-prose">
                    {t('populationFooter')}
                  </FieldDescription>
                </FieldGroup>
                <FieldDescription className="text-sm">
                  {t('totalProfiles', { count: result.totalCharacters.toLocaleString() })}
                </FieldDescription>
              </div>
            </CardContent>
          </Card>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <Card
              className="inline-flex min-w-0 max-w-full gap-0 py-0 sm:gap-0 sm:py-0"
              role="tablist"
            >
              <CardContent className="inline-flex flex-1 flex-wrap gap-1 p-1">
              {(
                [
                  ['achievements', t('tabAchievements')],
                  ['bestiary', t('tabBestiary')],
                  ['bosstiary', t('tabBosstiary')],
                  ['quests', t('tabQuests')],
                ] as const
              ).map(([key, lab]) => (
                <Button
                  key={key}
                  type="button"
                  role="tab"
                  variant={tab === key ? 'default' : 'ghost'}
                  size="sm"
                  onClick={() => setTab(key)}
                >
                  {lab}
                </Button>
              ))}
              </CardContent>
            </Card>
            <Input
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder={t('filterPlaceholder')}
              className="max-w-md"
              aria-label={t('filterPlaceholder')}
            />
          </div>

          {tab === 'achievements' ? (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">{t('tabAchievements')}</CardTitle>
                <CardDescription>
                  {soloMode
                    ? t('tabSummarySolo', {
                        owned: result.achievements.totalA.toLocaleString(),
                        total: result.achievements.rows.length.toLocaleString(),
                      })
                    : t('tabSummary', {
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
                        column="category"
                        sortKey={achievementSort.column}
                        direction={achievementSort.direction}
                        onSort={toggleAchievementSort}
                        label={t('colCategory')}
                        className="min-w-[9rem]"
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
                      {!soloMode ? (
                        <CompareSortableHead
                          column="onB"
                          sortKey={achievementSort.column}
                          direction={achievementSort.direction}
                          onSort={toggleAchievementSort}
                          label={labelB}
                          className="w-24"
                          align="center"
                        />
                      ) : null}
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
                        <TableCell className="text-sm text-muted-foreground">
                          {achievementCategoryLabel(r.category)}
                        </TableCell>
                        <TableCell className="text-center text-lg">
                          {r.onA ? t('markYes') : t('markNo')}
                        </TableCell>
                        {!soloMode ? (
                          <TableCell className="text-center text-lg">
                            {r.onB ? t('markYes') : t('markNo')}
                          </TableCell>
                        ) : null}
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
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">{t('tabBestiary')}</CardTitle>
                <CardDescription>
                  {soloMode
                    ? t('tabSummarySolo', {
                        owned: result.bestiary.totalA.toLocaleString(),
                        total: result.bestiary.rows.length.toLocaleString(),
                      })
                    : t('tabSummary', {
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
                      {!soloMode ? (
                        <CompareSortableHead
                          column="sideB"
                          sortKey={bestiarySort.column}
                          direction={bestiarySort.direction}
                          onSort={toggleBestiarySort}
                          label={labelB}
                          className="min-w-[8rem]"
                        />
                      ) : null}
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
                        {!soloMode ? (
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
                        ) : null}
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
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">{t('tabBosstiary')}</CardTitle>
                <CardDescription>
                  {soloMode
                    ? t('tabSummarySolo', {
                        owned: result.bosstiary.totalA.toLocaleString(),
                        total: result.bosstiary.rows.length.toLocaleString(),
                      })
                    : t('tabSummary', {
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
                      {!soloMode ? (
                        <CompareSortableHead
                          column="sideB"
                          sortKey={bosstiarySort.column}
                          direction={bosstiarySort.direction}
                          onSort={toggleBosstiarySort}
                          label={labelB}
                          className="min-w-[8rem]"
                        />
                      ) : null}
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
                        {!soloMode ? (
                          <TableCell className="text-sm">
                            {r.b ? (
                              t('stepKills', { step: r.b.step, kills: r.b.kills.toLocaleString() })
                            ) : (
                              <span className="text-muted-foreground">{t('markDash')}</span>
                            )}
                          </TableCell>
                        ) : null}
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

          {tab === 'quests' ? (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">{t('tabQuests')}</CardTitle>
                <CardDescription>
                  {soloMode
                    ? t('tabSummarySolo', {
                        owned: result.quests.totalA.toLocaleString(),
                        total: result.quests.rows.length.toLocaleString(),
                      })
                    : t('tabSummary', {
                        a: result.quests.totalA.toLocaleString(),
                        b: result.quests.totalB.toLocaleString(),
                        both: result.quests.both.length.toLocaleString(),
                      })}
                </CardDescription>
              </CardHeader>
              <div className="w-full overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <CompareSortableHead
                        column="name"
                        sortKey={questSort.column}
                        direction={questSort.direction}
                        onSort={toggleQuestSort}
                        label={t('colName')}
                        className="min-w-[12rem]"
                      />
                      <CompareSortableHead
                        column="onA"
                        sortKey={questSort.column}
                        direction={questSort.direction}
                        onSort={toggleQuestSort}
                        label={labelA}
                        className="w-24"
                        align="center"
                      />
                      {!soloMode ? (
                        <CompareSortableHead
                          column="onB"
                          sortKey={questSort.column}
                          direction={questSort.direction}
                          onSort={toggleQuestSort}
                          label={labelB}
                          className="w-24"
                          align="center"
                        />
                      ) : null}
                      <CompareSortableHead
                        column="populationPct"
                        sortKey={questSort.column}
                        direction={questSort.direction}
                        onSort={toggleQuestSort}
                        label={t('colGlobalPct')}
                        className="w-28"
                        align="end"
                      />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sortedQuestRows.map((r) => (
                      <TableRow key={r.slug}>
                        <TableCell>
                          <AchievementSpoilerTooltip
                            spoiler={r.legend}
                            triggerClassName="font-medium text-foreground border-muted-foreground/40"
                          >
                            <span className="font-medium text-foreground">{r.displayName}</span>
                          </AchievementSpoilerTooltip>
                        </TableCell>
                        <TableCell className="text-center text-lg">
                          {r.onA ? t('markYes') : t('markNo')}
                        </TableCell>
                        {!soloMode ? (
                          <TableCell className="text-center text-lg">
                            {r.onB ? t('markYes') : t('markNo')}
                          </TableCell>
                        ) : null}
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
