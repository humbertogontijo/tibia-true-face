'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useParams, useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { usePathname, useRouter } from '@/i18n/navigation'
import {
  comparePathWithQuery,
  compareStateFromSearchParams,
  compareUrlHasSortParams,
  compareUrlQuerySignature,
  EMPTY_COMPARE_FILTERS,
  filtersDeepEqual,
  serializeCompareUrlState,
  type ComparePageUrlState,
} from './compare-url-state'
import {
  achievementAvailabilityAvailable,
  achievementAvailabilityBlocked,
  achievementAvailabilityMwcInactive,
  achievementAvailabilitySeasonal,
  achievementAvailabilityUnlocked,
  bestiarySideToken,
  boolToYn,
  bosstiarySideToken,
  populationPctToken,
  ynNo,
  ynYes,
} from './compare-filter-keys'
import { CompareColumnFilter } from './compare-column-filter'
import {
  AchievementAvailabilityLabel,
  achievementAvailabilitySortRank,
} from '@/components/achievement-availability-label'
import {
  formatCharacterCompletenessPct,
  type AchievementCategory,
} from '@tibia-true-face/shared'
import type { CompareCompendiumResponse } from '@/lib/compareTypes'
import { fetchCompareCompendium } from './compare-fetch'
import { ComparePicker } from '@/components/compare-picker'
import { CompareCompletenessTab } from './compare-completeness-tab'
import { PageHeader } from '@/components/page-header'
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
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { AchievementSpoilerTooltip } from '@/components/achievement-spoiler-tooltip'
import { AchievementGradeIcons } from '@/components/achievement-grade-icons'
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

function passesIncluded(allow: string[] | undefined, token: string): boolean {
  if (allow === undefined) return true
  return allow.includes(token)
}

function bestiarySideLabel(
  side: CompareCompendiumResponse['bestiary']['rows'][number]['a'],
  t: (key: string, values?: Record<string, string | number>) => string,
): string {
  if (!side) return t('columnFilterNoProgress')
  const base = t('stepKills', { step: side.step, kills: side.kills.toLocaleString() })
  return side.masteryUnlocked ? `${base} · ${t('mastery')}` : base
}

function bosstiarySideLabel(
  side: CompareCompendiumResponse['bosstiary']['rows'][number]['a'],
  t: (key: string, values?: Record<string, string | number>) => string,
): string {
  if (!side) return t('columnFilterNoProgress')
  return t('stepKills', { step: side.step, kills: side.kills.toLocaleString() })
}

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
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const params = useParams<{ a?: string; b?: string }>()
  const routeA = typeof params.a === 'string' && params.a.trim() ? params.a.trim() : null
  const routeB = typeof params.b === 'string' && params.b.trim() ? params.b.trim() : null
  const initialUrlStateRef = useRef<ComparePageUrlState | null>(null)
  if (initialUrlStateRef.current === null) {
    initialUrlStateRef.current = compareStateFromSearchParams(
      Object.fromEntries(searchParams.entries()),
    )
  }
  const initialUrlState = initialUrlStateRef.current
  const { bestiaryName, bosstiaryName } = useCatalogLabels()
  const [aId, setAId] = useState<string | null>(routeA)
  const [bId, setBId] = useState<string | null>(routeB)
  const [nameA, setNameA] = useState<string | null>(null)
  const [nameB, setNameB] = useState<string | null>(null)
  const [result, setResult] = useState<CompareCompendiumResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [tab, setTab] = useState<CompareTab>(initialUrlState.tab)
  const [filters, setFilters] = useState<ComparePageUrlState['filters']>(initialUrlState.filters)
  const [achievementSort, setAchievementSort] = useState(initialUrlState.achievementSort)
  const [bestiarySort, setBestiarySort] = useState(initialUrlState.bestiarySort)
  const [bosstiarySort, setBosstiarySort] = useState(initialUrlState.bosstiarySort)
  const [questSort, setQuestSort] = useState(initialUrlState.questSort)
  const [shareCopied, setShareCopied] = useState(false)
  const lastSuccessfulFetchKeyRef = useRef<string | null>(null)
  const compareFetchRequestIdRef = useRef(0)
  const lastComparePairRef = useRef<string | null>(null)
  const urlStateHydratedRef = useRef(false)

  /** Previous table order for stable tie-breaks when the primary sort key ties (sequential sorts compose like multi-sort). */
  const achievementIdKeyRef = useRef<string>('')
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

  const achievementAvailabilityLabel = useCallback(
    (a: 'unlocked' | 'available' | 'blocked' | 'seasonal' | 'mwc_inactive' | 'mwc_unknown') => {
      switch (a) {
        case 'unlocked':
          return t('achAvailUnlocked')
        case 'available':
          return t('achAvailAvailable')
        case 'blocked':
          return t('achAvailBlocked')
        case 'seasonal':
          return t('achAvailSeasonal')
        case 'mwc_inactive':
        case 'mwc_unknown':
          return t('achAvailMwcInactive')
      }
    },
    [t],
  )

  useEffect(() => {
    setAId(routeA)
    setBId(routeB)
  }, [routeA, routeB])

  const loadComparison = useCallback(
    async (subjectA: string, subjectB: string | null) => {
      const fetchKey = `${subjectA}\0${subjectB ?? ''}`
      if (lastSuccessfulFetchKeyRef.current === fetchKey) return
      const requestId = ++compareFetchRequestIdRef.current
      setError(null)
      setLoading(true)
      const { data, error: fetchError } = await fetchCompareCompendium(subjectA, subjectB)
      if (requestId !== compareFetchRequestIdRef.current) return
      setLoading(false)
      if (fetchError || !data) {
        setError(fetchError ?? 'load_failed')
        setResult(null)
        setNameA(null)
        setNameB(null)
        return
      }
      setResult(data)
      setNameA(data.subjectAName)
      setNameB(data.subjectBName ?? null)
      lastSuccessfulFetchKeyRef.current = fetchKey
    },
    [],
  )

  const compareUrlBundle = useMemo(
    (): ComparePageUrlState => ({
      tab,
      achievementSort,
      bestiarySort,
      bosstiarySort,
      questSort,
      filters,
    }),
    [tab, achievementSort, bestiarySort, bosstiarySort, questSort, filters],
  )

  const run = useCallback(() => {
    if (!aId) return
    router.push(comparePathWithQuery(aId, bId, compareUrlBundle))
  }, [aId, bId, compareUrlBundle, router])

  useEffect(() => {
    if (!routeA) {
      setResult(null)
      setError(null)
      setNameA(null)
      setNameB(null)
      lastSuccessfulFetchKeyRef.current = null
      return
    }
    void loadComparison(routeA, routeB)
  }, [routeA, routeB, loadComparison])

  useEffect(() => {
    const next = compareStateFromSearchParams(Object.fromEntries(searchParams.entries()))
    setTab((p) => (p === next.tab ? p : next.tab))
    setAchievementSort((p) =>
      p.column === next.achievementSort.column && p.direction === next.achievementSort.direction
        ? p
        : next.achievementSort,
    )
    setBestiarySort((p) =>
      p.column === next.bestiarySort.column && p.direction === next.bestiarySort.direction
        ? p
        : next.bestiarySort,
    )
    setBosstiarySort((p) =>
      p.column === next.bosstiarySort.column && p.direction === next.bosstiarySort.direction
        ? p
        : next.bosstiarySort,
    )
    setQuestSort((p) =>
      p.column === next.questSort.column && p.direction === next.questSort.direction
        ? p
        : next.questSort,
    )
    setFilters((p) => (filtersDeepEqual(p, next.filters) ? p : next.filters))
    urlStateHydratedRef.current = true
  }, [searchParams])

  useEffect(() => {
    if (!urlStateHydratedRef.current) return
    const nextSig = compareUrlQuerySignature(serializeCompareUrlState(compareUrlBundle))
    const curSig = compareUrlQuerySignature(new URLSearchParams(searchParams.toString()))
    if (nextSig === curSig) return
    const qs = serializeCompareUrlState(compareUrlBundle).toString()
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
  }, [compareUrlBundle, pathname, router, searchParams])

  useEffect(() => {
    if (!aId) {
      lastComparePairRef.current = null
      return
    }
    const pairKey = `${aId}\0${bId ?? ''}`
    if (lastComparePairRef.current === null) {
      lastComparePairRef.current = pairKey
      return
    }
    if (lastComparePairRef.current === pairKey) return
    lastComparePairRef.current = pairKey
    setFilters(EMPTY_COMPARE_FILTERS)
  }, [aId, bId])

  useEffect(() => {
    if (!result) return
    const sp = Object.fromEntries(searchParams.entries())
    if (compareUrlHasSortParams(sp)) return
    if (result.mode === 'solo') {
      setAchievementSort({ column: 'coOccurrencePct', direction: 'desc' })
      setBestiarySort({ column: 'populationPct', direction: 'desc' })
      setBosstiarySort({ column: 'populationPct', direction: 'desc' })
      setQuestSort({ column: 'populationPct', direction: 'desc' })
    } else {
      setAchievementSort({ column: 'name', direction: 'asc' })
      setBestiarySort({ column: 'name', direction: 'asc' })
      setBosstiarySort({ column: 'name', direction: 'asc' })
      setQuestSort({ column: 'name', direction: 'asc' })
    }
  }, [result, searchParams])

  const ynFilterOptions = useMemo(
    () => [
      { value: ynYes, label: t('filterYes') },
      { value: ynNo, label: t('filterNo') },
    ],
    [t],
  )

  const achievementNameFilterOptions = useMemo(() => {
    if (!result) return []
    const m = new Map<string, string>()
    for (const r of result.achievements.rows) {
      if (!m.has(r.achievementId)) m.set(r.achievementId, r.displayName)
    }
    return [...m.entries()]
      .sort((a, b) => sortByLocale(a[1], b[1]))
      .map(([value, label]) => ({ value, label }))
  }, [result])

  const achievementCategoryFilterOptions = useMemo(() => {
    if (!result) return []
    const cats = [...new Set(result.achievements.rows.map((r) => r.category))]
    cats.sort((a, b) =>
      sortByLocale(achievementCategoryLabel(a), achievementCategoryLabel(b)),
    )
    return cats.map((c) => ({
      value: c,
      label: achievementCategoryLabel(c),
    }))
  }, [result, achievementCategoryLabel])

  const achievementPopFilterOptions = useMemo(() => {
    if (!result) return []
    const m = new Map<string, string>()
    for (const r of result.achievements.rows) {
      const tok = populationPctToken(r.populationPct)
      if (!m.has(tok)) m.set(tok, formatPopulationPercent(r.populationPct))
    }
    return [...m.entries()]
      .sort((a, b) => Number(a[0]) - Number(b[0]))
      .map(([value, label]) => ({ value, label }))
  }, [result])

  const achievementCoOccurrenceFilterOptions = useMemo(() => {
    if (!result) return []
    const m = new Map<string, string>()
    for (const r of result.achievements.rows) {
      const tok = populationPctToken(r.coOccurrencePct)
      if (!m.has(tok)) m.set(tok, formatPopulationPercent(r.coOccurrencePct))
    }
    return [...m.entries()]
      .sort((a, b) => Number(a[0]) - Number(b[0]))
      .map(([value, label]) => ({ value, label }))
  }, [result])

  const achievementAvailabilityFilterOptions = useMemo(
    () => [
      { value: achievementAvailabilityUnlocked, label: t('achAvailUnlocked') },
      { value: achievementAvailabilityAvailable, label: t('achAvailAvailable') },
      { value: achievementAvailabilitySeasonal, label: t('achAvailSeasonal') },
      { value: achievementAvailabilityMwcInactive, label: t('achAvailMwcInactive') },
      { value: achievementAvailabilityBlocked, label: t('achAvailBlocked') },
    ],
    [t],
  )

  const questNameFilterOptions = useMemo(() => {
    if (!result) return []
    const m = new Map<string, string>()
    for (const r of result.quests.rows) {
      if (!m.has(r.slug)) m.set(r.slug, r.displayName)
    }
    return [...m.entries()]
      .sort((a, b) => sortByLocale(a[1], b[1]))
      .map(([value, label]) => ({ value, label }))
  }, [result])

  const questPopFilterOptions = useMemo(() => {
    if (!result) return []
    const m = new Map<string, string>()
    for (const r of result.quests.rows) {
      const tok = populationPctToken(r.populationPct)
      if (!m.has(tok)) m.set(tok, formatPopulationPercent(r.populationPct))
    }
    return [...m.entries()]
      .sort((a, b) => Number(a[0]) - Number(b[0]))
      .map(([value, label]) => ({ value, label }))
  }, [result])

  const bestiaryNameFilterOptions = useMemo(() => {
    if (!result) return []
    const m = new Map<string, string>()
    for (const r of result.bestiary.rows) {
      const label = compendiumEntryDisplayName(
        r.slug,
        bestiaryName,
        r.displayNameA,
        r.displayNameB,
      )
      if (!m.has(r.slug)) m.set(r.slug, label)
    }
    return [...m.entries()]
      .sort((a, b) => sortByLocale(a[1], b[1]))
      .map(([value, label]) => ({ value, label }))
  }, [result, bestiaryName])

  const bestiarySideAFilterOptions = useMemo(() => {
    if (!result) return []
    const m = new Map<string, string>()
    for (const r of result.bestiary.rows) {
      const tok = bestiarySideToken(r.a)
      if (!m.has(tok)) m.set(tok, bestiarySideLabel(r.a, t))
    }
    return [...m.entries()]
      .sort((a, b) => sortByLocale(a[1], b[1]))
      .map(([value, label]) => ({ value, label }))
  }, [result, t])

  const bestiarySideBFilterOptions = useMemo(() => {
    if (!result) return []
    const m = new Map<string, string>()
    for (const r of result.bestiary.rows) {
      const tok = bestiarySideToken(r.b)
      if (!m.has(tok)) m.set(tok, bestiarySideLabel(r.b, t))
    }
    return [...m.entries()]
      .sort((a, b) => sortByLocale(a[1], b[1]))
      .map(([value, label]) => ({ value, label }))
  }, [result, t])

  const bestiaryPopFilterOptions = useMemo(() => {
    if (!result) return []
    const m = new Map<string, string>()
    for (const r of result.bestiary.rows) {
      const tok = populationPctToken(r.populationPct)
      if (!m.has(tok)) m.set(tok, formatPopulationPercent(r.populationPct))
    }
    return [...m.entries()]
      .sort((a, b) => Number(a[0]) - Number(b[0]))
      .map(([value, label]) => ({ value, label }))
  }, [result])

  const bosstiaryNameFilterOptions = useMemo(() => {
    if (!result) return []
    const m = new Map<string, string>()
    for (const r of result.bosstiary.rows) {
      const label = compendiumEntryDisplayName(
        r.slug,
        bosstiaryName,
        r.displayNameA,
        r.displayNameB,
      )
      if (!m.has(r.slug)) m.set(r.slug, label)
    }
    return [...m.entries()]
      .sort((a, b) => sortByLocale(a[1], b[1]))
      .map(([value, label]) => ({ value, label }))
  }, [result, bosstiaryName])

  const bosstiarySideAFilterOptions = useMemo(() => {
    if (!result) return []
    const m = new Map<string, string>()
    for (const r of result.bosstiary.rows) {
      const tok = bosstiarySideToken(r.a)
      if (!m.has(tok)) m.set(tok, bosstiarySideLabel(r.a, t))
    }
    return [...m.entries()]
      .sort((a, b) => sortByLocale(a[1], b[1]))
      .map(([value, label]) => ({ value, label }))
  }, [result, t])

  const bosstiarySideBFilterOptions = useMemo(() => {
    if (!result) return []
    const m = new Map<string, string>()
    for (const r of result.bosstiary.rows) {
      const tok = bosstiarySideToken(r.b)
      if (!m.has(tok)) m.set(tok, bosstiarySideLabel(r.b, t))
    }
    return [...m.entries()]
      .sort((a, b) => sortByLocale(a[1], b[1]))
      .map(([value, label]) => ({ value, label }))
  }, [result, t])

  const bosstiaryPopFilterOptions = useMemo(() => {
    if (!result) return []
    const m = new Map<string, string>()
    for (const r of result.bosstiary.rows) {
      const tok = populationPctToken(r.populationPct)
      if (!m.has(tok)) m.set(tok, formatPopulationPercent(r.populationPct))
    }
    return [...m.entries()]
      .sort((a, b) => Number(a[0]) - Number(b[0]))
      .map(([value, label]) => ({ value, label }))
  }, [result])

  const filteredAchievementRows = useMemo(() => {
    if (!result) return []
    const fa = filters.achievements
    return result.achievements.rows.filter((r) => {
      if (!passesIncluded(fa.achievementId, r.achievementId)) return false
      if (!passesIncluded(fa.category, r.category)) return false
      if (!passesIncluded(fa.onA, boolToYn(r.onA))) return false
      if (!passesIncluded(fa.onB, boolToYn(r.onB))) return false
      if (!passesIncluded(fa.availability, r.availability)) return false
      if (!passesIncluded(fa.populationPct, populationPctToken(r.populationPct))) return false
      if (!passesIncluded(fa.coOccurrencePct, populationPctToken(r.coOccurrencePct)))
        return false
      return true
    })
  }, [result, filters.achievements])

  const filteredBestiaryRows = useMemo(() => {
    if (!result) return []
    const fb = filters.bestiary
    return result.bestiary.rows.filter((r) => {
      if (!passesIncluded(fb.slug, r.slug)) return false
      if (!passesIncluded(fb.sideA, bestiarySideToken(r.a))) return false
      if (!passesIncluded(fb.sideB, bestiarySideToken(r.b))) return false
      if (!passesIncluded(fb.populationPct, populationPctToken(r.populationPct)))
        return false
      return true
    })
  }, [result, filters.bestiary])

  const filteredBosstiaryRows = useMemo(() => {
    if (!result) return []
    const fs = filters.bosstiary
    return result.bosstiary.rows.filter((r) => {
      if (!passesIncluded(fs.slug, r.slug)) return false
      if (!passesIncluded(fs.sideA, bosstiarySideToken(r.a))) return false
      if (!passesIncluded(fs.sideB, bosstiarySideToken(r.b))) return false
      if (!passesIncluded(fs.populationPct, populationPctToken(r.populationPct)))
        return false
      return true
    })
  }, [result, filters.bosstiary])

  const filteredQuestRows = useMemo(() => {
    if (!result) return []
    const fq = filters.quests
    return result.quests.rows.filter((r) => {
      if (!passesIncluded(fq.slug, r.slug)) return false
      if (!passesIncluded(fq.onA, boolToYn(r.onA))) return false
      if (!passesIncluded(fq.onB, boolToYn(r.onB))) return false
      if (!passesIncluded(fq.populationPct, populationPctToken(r.populationPct))) return false
      return true
    })
  }, [result, filters.quests])

  const sortedAchievementRows = useMemo(() => {
    const rows = [...filteredAchievementRows]
    const slugKey = rows.map((r) => r.achievementId).join('\0')
    if (achievementIdKeyRef.current !== slugKey) {
      achievementIdKeyRef.current = slugKey
      achievementOrderRef.current = new Map(rows.map((r, i) => [r.achievementId, i]))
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
        case 'grade':
          cmp = (ra.grade ?? -1) - (rb.grade ?? -1)
          break
        case 'points':
          cmp = (ra.points ?? -1) - (rb.points ?? -1)
          break
        case 'onA':
          cmp = +ra.onA - +rb.onA
          break
        case 'onB':
          cmp = +ra.onB - +rb.onB
          break
        case 'availability':
          cmp =
            achievementAvailabilitySortRank(ra.availability) -
            achievementAvailabilitySortRank(rb.availability)
          break
        case 'populationPct':
          cmp = ra.populationPct - rb.populationPct
          break
        case 'coOccurrencePct':
          cmp = ra.coOccurrencePct - rb.coOccurrencePct
          break
        default:
          break
      }
      if (cmp !== 0) return cmp * mul
      return tieSlug(ra.achievementId, rb.achievementId)
    })
    achievementOrderRef.current = new Map(rows.map((r, i) => [r.achievementId, i]))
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
  const completenessLabelA = formatCharacterCompletenessPct(result?.completeness.a?.ratio ?? null)
  const completenessLabelB = formatCharacterCompletenessPct(result?.completeness.b?.ratio ?? null)

  return (
    <div className="mx-auto w-full max-w-screen-2xl space-y-8 md:space-y-10">
      <PageHeader eyebrow={t('eyebrow')} title={t('title')} description={t('description')}>
        {aId ? (
          <Button type="button" variant="outline" size="sm" className="shrink-0" onClick={copyCompareLink}>
            {shareCopied ? t('copyShareLinkDone') : t('copyShareLink')}
          </Button>
        ) : null}
      </PageHeader>

      <ComparePicker
        aId={aId}
        bId={bId}
        onAIdChange={setAId}
        onBIdChange={setBId}
        onCompare={run}
        compareDisabled={!aId || loading}
      />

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
                  {completenessLabelA != null || completenessLabelB != null ? (
                    <button
                      type="button"
                      onClick={() => setTab('completeness')}
                      className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-left text-sm tabular-nums text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                    >
                      {completenessLabelA != null ? (
                        <span>
                          {soloMode ? t('completeness') : `${labelA}: `}
                          <span className="font-semibold text-foreground">{completenessLabelA}</span>
                        </span>
                      ) : null}
                      {!soloMode && completenessLabelB != null ? (
                        <span>
                          {`${labelB}: `}
                          <span className="font-semibold text-foreground">{completenessLabelB}</span>
                        </span>
                      ) : null}
                    </button>
                  ) : null}
                  <FieldDescription className="mt-2 max-w-prose">
                    {soloMode ? t('roadmapHintSolo') : t('roadmapHintDuo')}
                  </FieldDescription>
                  <FieldDescription className="mt-1 max-w-prose text-xs">
                    {t('populationFooter')}
                  </FieldDescription>
                </FieldGroup>
                <FieldDescription className="text-sm">
                  {t('totalProfiles', { count: result.totalCharacters.toLocaleString() })}
                </FieldDescription>
              </div>
            </CardContent>
          </Card>

          <div>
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
                  ['completeness', t('tabCompleteness')],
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
          </div>

          {tab === 'achievements' ? (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">{t('tabAchievements')}</CardTitle>
                <CardDescription className="space-y-1">
                  <span>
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
                  </span>
                  <span className="block text-xs">
                    {t('cohortSummary', {
                      count: result.achievements.cohortSize.toLocaleString(),
                      overlap: result.achievements.cohortMinOverlap.toLocaleString(),
                      total: result.achievements.totalA.toLocaleString(),
                    })}
                  </span>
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
                        columnFilter={
                          <CompareColumnFilter
                            columnLabel={t('colName')}
                            options={achievementNameFilterOptions}
                            included={filters.achievements.achievementId}
                            onIncludedChange={(next) =>
                              setFilters((f) => {
                                const achievements = { ...f.achievements }
                                if (next === undefined) delete achievements.achievementId
                                else achievements.achievementId = next
                                return { ...f, achievements }
                              })
                            }
                          />
                        }
                      />
                      <CompareSortableHead
                        column="category"
                        sortKey={achievementSort.column}
                        direction={achievementSort.direction}
                        onSort={toggleAchievementSort}
                        label={t('colCategory')}
                        className="min-w-[9rem]"
                        columnFilter={
                          <CompareColumnFilter
                            columnLabel={t('colCategory')}
                            options={achievementCategoryFilterOptions}
                            included={filters.achievements.category}
                            onIncludedChange={(next) =>
                              setFilters((f) => {
                                const achievements = { ...f.achievements }
                                if (next === undefined) delete achievements.category
                                else achievements.category = next
                                return { ...f, achievements }
                              })
                            }
                          />
                        }
                      />
                      <CompareSortableHead
                        column="grade"
                        sortKey={achievementSort.column}
                        direction={achievementSort.direction}
                        onSort={toggleAchievementSort}
                        label={t('colGrade')}
                        className="w-24"
                        align="center"
                      />
                      <CompareSortableHead
                        column="points"
                        sortKey={achievementSort.column}
                        direction={achievementSort.direction}
                        onSort={toggleAchievementSort}
                        label={t('colPoints')}
                        className="w-20"
                        align="end"
                      />
                      <CompareSortableHead
                        column="availability"
                        sortKey={achievementSort.column}
                        direction={achievementSort.direction}
                        onSort={toggleAchievementSort}
                        label={t('colAvailability')}
                        className="w-28"
                        align="center"
                        columnFilter={
                          <CompareColumnFilter
                            columnLabel={t('colAvailability')}
                            options={achievementAvailabilityFilterOptions}
                            included={filters.achievements.availability}
                            onIncludedChange={(next) =>
                              setFilters((f) => {
                                const achievements = { ...f.achievements }
                                if (next === undefined) delete achievements.availability
                                else achievements.availability = next
                                return { ...f, achievements }
                              })
                            }
                            align="center"
                          />
                        }
                      />
                      {!soloMode ? (
                        <CompareSortableHead
                          column="onA"
                          sortKey={achievementSort.column}
                          direction={achievementSort.direction}
                          onSort={toggleAchievementSort}
                          label={labelA}
                          className="w-24"
                          align="center"
                          columnFilter={
                            <CompareColumnFilter
                              columnLabel={labelA}
                              options={ynFilterOptions}
                              included={filters.achievements.onA}
                              onIncludedChange={(next) =>
                                setFilters((f) => {
                                  const achievements = { ...f.achievements }
                                  if (next === undefined) delete achievements.onA
                                  else achievements.onA = next
                                  return { ...f, achievements }
                                })
                              }
                              align="center"
                            />
                          }
                        />
                      ) : null}
                      {!soloMode ? (
                        <CompareSortableHead
                          column="onB"
                          sortKey={achievementSort.column}
                          direction={achievementSort.direction}
                          onSort={toggleAchievementSort}
                          label={labelB}
                          className="w-24"
                          align="center"
                          columnFilter={
                            <CompareColumnFilter
                              columnLabel={labelB}
                              options={ynFilterOptions}
                              included={filters.achievements.onB}
                              onIncludedChange={(next) =>
                                setFilters((f) => {
                                  const achievements = { ...f.achievements }
                                  if (next === undefined) delete achievements.onB
                                  else achievements.onB = next
                                  return { ...f, achievements }
                                })
                              }
                              align="center"
                            />
                          }
                        />
                      ) : null}
                      <CompareSortableHead
                        column="coOccurrencePct"
                        sortKey={achievementSort.column}
                        direction={achievementSort.direction}
                        onSort={toggleAchievementSort}
                        label={t('colCoOccurrencePct')}
                        className="w-28"
                        align="end"
                        columnFilter={
                          <CompareColumnFilter
                            columnLabel={t('colCoOccurrencePct')}
                            options={achievementCoOccurrenceFilterOptions}
                            included={filters.achievements.coOccurrencePct}
                            onIncludedChange={(next) =>
                              setFilters((f) => {
                                const achievements = { ...f.achievements }
                                if (next === undefined) delete achievements.coOccurrencePct
                                else achievements.coOccurrencePct = next
                                return { ...f, achievements }
                              })
                            }
                            align="end"
                          />
                        }
                      />
                      <CompareSortableHead
                        column="populationPct"
                        sortKey={achievementSort.column}
                        direction={achievementSort.direction}
                        onSort={toggleAchievementSort}
                        label={t('colGlobalPct')}
                        className="w-28"
                        align="end"
                        columnFilter={
                          <CompareColumnFilter
                            columnLabel={t('colGlobalPct')}
                            options={achievementPopFilterOptions}
                            included={filters.achievements.populationPct}
                            onIncludedChange={(next) =>
                              setFilters((f) => {
                                const achievements = { ...f.achievements }
                                if (next === undefined) delete achievements.populationPct
                                else achievements.populationPct = next
                                return { ...f, achievements }
                              })
                            }
                            align="end"
                          />
                        }
                      />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sortedAchievementRows.map((r) => (
                      <TableRow key={r.achievementId}>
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
                        <TableCell className="text-center">
                          <AchievementGradeIcons grade={r.grade} />
                        </TableCell>
                        <TableCell className="text-end tabular-nums text-muted-foreground">
                          {r.points ?? t('markDash')}
                        </TableCell>
                        <TableCell className="text-center">
                          <AchievementAvailabilityLabel
                            availability={r.availability}
                            unlockedLabel={achievementAvailabilityLabel('unlocked')}
                            availableLabel={achievementAvailabilityLabel('available')}
                            blockedLabel={achievementAvailabilityLabel('blocked')}
                            seasonalLabel={achievementAvailabilityLabel('seasonal')}
                            mwcInactiveLabel={achievementAvailabilityLabel('mwc_inactive')}
                            availableFrom={r.availableFrom}
                            mwcTitle={r.mwcTitle}
                            questTimeRaw={r.questTimeRaw}
                          />
                        </TableCell>
                        {!soloMode ? (
                          <TableCell className="text-center text-lg">
                            {r.onA ? t('markYes') : t('markNo')}
                          </TableCell>
                        ) : null}
                        {!soloMode ? (
                          <TableCell className="text-center text-lg">
                            {r.onB ? t('markYes') : t('markNo')}
                          </TableCell>
                        ) : null}
                        <TableCell className="text-end tabular-nums text-muted-foreground">
                          {formatPopulationPercent(r.coOccurrencePct)}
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
                        columnFilter={
                          <CompareColumnFilter
                            columnLabel={t('colName')}
                            options={bestiaryNameFilterOptions}
                            included={filters.bestiary.slug}
                            onIncludedChange={(next) =>
                              setFilters((f) => {
                                const bestiary = { ...f.bestiary }
                                if (next === undefined) delete bestiary.slug
                                else bestiary.slug = next
                                return { ...f, bestiary }
                              })
                            }
                          />
                        }
                      />
                      <CompareSortableHead
                        column="sideA"
                        sortKey={bestiarySort.column}
                        direction={bestiarySort.direction}
                        onSort={toggleBestiarySort}
                        label={labelA}
                        className="min-w-[8rem]"
                        columnFilter={
                          <CompareColumnFilter
                            columnLabel={labelA}
                            options={bestiarySideAFilterOptions}
                            included={filters.bestiary.sideA}
                            onIncludedChange={(next) =>
                              setFilters((f) => {
                                const bestiary = { ...f.bestiary }
                                if (next === undefined) delete bestiary.sideA
                                else bestiary.sideA = next
                                return { ...f, bestiary }
                              })
                            }
                          />
                        }
                      />
                      {!soloMode ? (
                        <CompareSortableHead
                          column="sideB"
                          sortKey={bestiarySort.column}
                          direction={bestiarySort.direction}
                          onSort={toggleBestiarySort}
                          label={labelB}
                          className="min-w-[8rem]"
                          columnFilter={
                            <CompareColumnFilter
                              columnLabel={labelB}
                              options={bestiarySideBFilterOptions}
                              included={filters.bestiary.sideB}
                              onIncludedChange={(next) =>
                                setFilters((f) => {
                                  const bestiary = { ...f.bestiary }
                                  if (next === undefined) delete bestiary.sideB
                                  else bestiary.sideB = next
                                  return { ...f, bestiary }
                                })
                              }
                            />
                          }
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
                        columnFilter={
                          <CompareColumnFilter
                            columnLabel={t('colGlobalPct')}
                            options={bestiaryPopFilterOptions}
                            included={filters.bestiary.populationPct}
                            onIncludedChange={(next) =>
                              setFilters((f) => {
                                const bestiary = { ...f.bestiary }
                                if (next === undefined) delete bestiary.populationPct
                                else bestiary.populationPct = next
                                return { ...f, bestiary }
                              })
                            }
                            align="end"
                          />
                        }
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
                        columnFilter={
                          <CompareColumnFilter
                            columnLabel={t('colName')}
                            options={bosstiaryNameFilterOptions}
                            included={filters.bosstiary.slug}
                            onIncludedChange={(next) =>
                              setFilters((f) => {
                                const bosstiary = { ...f.bosstiary }
                                if (next === undefined) delete bosstiary.slug
                                else bosstiary.slug = next
                                return { ...f, bosstiary }
                              })
                            }
                          />
                        }
                      />
                      <CompareSortableHead
                        column="sideA"
                        sortKey={bosstiarySort.column}
                        direction={bosstiarySort.direction}
                        onSort={toggleBosstiarySort}
                        label={labelA}
                        className="min-w-[8rem]"
                        columnFilter={
                          <CompareColumnFilter
                            columnLabel={labelA}
                            options={bosstiarySideAFilterOptions}
                            included={filters.bosstiary.sideA}
                            onIncludedChange={(next) =>
                              setFilters((f) => {
                                const bosstiary = { ...f.bosstiary }
                                if (next === undefined) delete bosstiary.sideA
                                else bosstiary.sideA = next
                                return { ...f, bosstiary }
                              })
                            }
                          />
                        }
                      />
                      {!soloMode ? (
                        <CompareSortableHead
                          column="sideB"
                          sortKey={bosstiarySort.column}
                          direction={bosstiarySort.direction}
                          onSort={toggleBosstiarySort}
                          label={labelB}
                          className="min-w-[8rem]"
                          columnFilter={
                            <CompareColumnFilter
                              columnLabel={labelB}
                              options={bosstiarySideBFilterOptions}
                              included={filters.bosstiary.sideB}
                              onIncludedChange={(next) =>
                                setFilters((f) => {
                                  const bosstiary = { ...f.bosstiary }
                                  if (next === undefined) delete bosstiary.sideB
                                  else bosstiary.sideB = next
                                  return { ...f, bosstiary }
                                })
                              }
                            />
                          }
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
                        columnFilter={
                          <CompareColumnFilter
                            columnLabel={t('colGlobalPct')}
                            options={bosstiaryPopFilterOptions}
                            included={filters.bosstiary.populationPct}
                            onIncludedChange={(next) =>
                              setFilters((f) => {
                                const bosstiary = { ...f.bosstiary }
                                if (next === undefined) delete bosstiary.populationPct
                                else bosstiary.populationPct = next
                                return { ...f, bosstiary }
                              })
                            }
                            align="end"
                          />
                        }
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
                        columnFilter={
                          <CompareColumnFilter
                            columnLabel={t('colName')}
                            options={questNameFilterOptions}
                            included={filters.quests.slug}
                            onIncludedChange={(next) =>
                              setFilters((f) => {
                                const quests = { ...f.quests }
                                if (next === undefined) delete quests.slug
                                else quests.slug = next
                                return { ...f, quests }
                              })
                            }
                          />
                        }
                      />
                      <CompareSortableHead
                        column="onA"
                        sortKey={questSort.column}
                        direction={questSort.direction}
                        onSort={toggleQuestSort}
                        label={labelA}
                        className="w-24"
                        align="center"
                        columnFilter={
                          <CompareColumnFilter
                            columnLabel={labelA}
                            options={ynFilterOptions}
                            included={filters.quests.onA}
                            onIncludedChange={(next) =>
                              setFilters((f) => {
                                const quests = { ...f.quests }
                                if (next === undefined) delete quests.onA
                                else quests.onA = next
                                return { ...f, quests }
                              })
                            }
                            align="center"
                          />
                        }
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
                          columnFilter={
                            <CompareColumnFilter
                              columnLabel={labelB}
                              options={ynFilterOptions}
                              included={filters.quests.onB}
                              onIncludedChange={(next) =>
                                setFilters((f) => {
                                  const quests = { ...f.quests }
                                  if (next === undefined) delete quests.onB
                                  else quests.onB = next
                                  return { ...f, quests }
                                })
                              }
                              align="center"
                            />
                          }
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
                        columnFilter={
                          <CompareColumnFilter
                            columnLabel={t('colGlobalPct')}
                            options={questPopFilterOptions}
                            included={filters.quests.populationPct}
                            onIncludedChange={(next) =>
                              setFilters((f) => {
                                const quests = { ...f.quests }
                                if (next === undefined) delete quests.populationPct
                                else quests.populationPct = next
                                return { ...f, quests }
                              })
                            }
                            align="end"
                          />
                        }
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

          {tab === 'completeness' ? (
            <CompareCompletenessTab
              sideA={result.completeness.a}
              sideB={result.completeness.b}
              labelA={labelA}
              labelB={labelB}
              soloMode={soloMode}
            />
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
