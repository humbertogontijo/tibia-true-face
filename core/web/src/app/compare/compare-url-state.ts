/**
 * URL query state for `/compare` and `/compare/:a/:b` (tab, sorts, Excel-style column filters).
 */

import { compareCharactersPath } from '@/lib/routes'
import type {
  AchievementSortKey,
  CompareTab,
  HuntSortKey,
  SortDir,
} from './compare-helpers'

export type AchievementTabFilters = {
  achievementId?: string[]
  category?: string[]
  onA?: string[]
  onB?: string[]
  availability?: string[]
  populationPct?: string[]
  coOccurrencePct?: string[]
}

export type HuntTabFilters = {
  slug?: string[]
  sideA?: string[]
  sideB?: string[]
  populationPct?: string[]
}

export type QuestTabFilters = {
  slug?: string[]
  onA?: string[]
  onB?: string[]
  populationPct?: string[]
}

export type CompareAllTabFilters = {
  achievements: AchievementTabFilters
  bestiary: HuntTabFilters
  bosstiary: HuntTabFilters
  quests: QuestTabFilters
}

export const EMPTY_COMPARE_FILTERS: CompareAllTabFilters = {
  achievements: {},
  bestiary: {},
  bosstiary: {},
  quests: {},
}

export type ComparePageUrlState = {
  tab: CompareTab
  achievementSort: { column: AchievementSortKey; direction: SortDir }
  bestiarySort: { column: HuntSortKey; direction: SortDir }
  bosstiarySort: { column: HuntSortKey; direction: SortDir }
  questSort: { column: AchievementSortKey; direction: SortDir }
  filters: CompareAllTabFilters
}

const TAB_SET = new Set<string>(['achievements', 'bestiary', 'bosstiary', 'quests', 'completeness'])
const DIR_SET = new Set<string>(['asc', 'desc'])
const YN = new Set<string>(['y', 'n'])

const ACH_COL = new Set<string>([
  'name',
  'category',
  'grade',
  'points',
  'onA',
  'onB',
  'availability',
  'populationPct',
  'coOccurrencePct',
])
const HUNT_COL = new Set<string>(['name', 'sideA', 'sideB', 'populationPct'])
const QUEST_COL = new Set<string>(['name', 'onA', 'onB', 'populationPct'])

const COMPARE_URL_DEFAULTS: ComparePageUrlState = {
  tab: 'achievements',
  achievementSort: { column: 'name', direction: 'asc' },
  bestiarySort: { column: 'name', direction: 'asc' },
  bosstiarySort: { column: 'name', direction: 'asc' },
  questSort: { column: 'name', direction: 'asc' },
  filters: EMPTY_COMPARE_FILTERS,
}

const MAX_FILTER_TOKENS = 40

function sanitizeDir(raw: string | undefined): SortDir | null {
  if (!raw || !DIR_SET.has(raw)) return null
  return raw as SortDir
}

function parseSortPair<C extends string>(
  colRaw: string | undefined,
  dirRaw: string | undefined,
  allowed: Set<string>,
  fallback: { column: C; direction: SortDir },
): { column: C; direction: SortDir } {
  const direction = sanitizeDir(dirRaw) ?? fallback.direction
  const col = colRaw?.trim()
  if (col && allowed.has(col)) return { column: col as C, direction }
  return { column: fallback.column, direction }
}

function parseCsvList(raw: string | undefined): string[] | undefined {
  if (!raw?.trim()) return undefined
  const parts = raw
    .split(',')
    .map((s) => decodeURIComponent(s.trim()))
    .filter((s) => s.length > 0)
  if (parts.length === 0) return undefined
  return [...new Set(parts)].slice(0, MAX_FILTER_TOKENS)
}

function parseYnList(raw: string | undefined): string[] | undefined {
  const xs = parseCsvList(raw)
  if (!xs) return undefined
  const ok = xs.filter((x) => YN.has(x))
  return ok.length ? ok : undefined
}

function serializeCsvList(xs: string[] | undefined): string | undefined {
  if (!xs?.length) return undefined
  const s = [...new Set(xs)].slice(0, MAX_FILTER_TOKENS).join(',')
  return s || undefined
}

function filtersFromSearchParams(
  get: (k: string) => string | undefined,
): CompareAllTabFilters {
  return {
    achievements: {
      achievementId: parseCsvList(get('fach_id')),
      category: parseCsvList(get('fach_cat')),
      onA: parseYnList(get('fach_ya')),
      onB: parseYnList(get('fach_yb')),
      availability: parseCsvList(get('fach_avail')),
      populationPct: parseCsvList(get('fach_pop')),
      coOccurrencePct: parseCsvList(get('fach_cohort')),
    },
    bestiary: {
      slug: parseCsvList(get('fbst_slug')),
      sideA: parseCsvList(get('fbst_sa')),
      sideB: parseCsvList(get('fbst_sb')),
      populationPct: parseCsvList(get('fbst_pop')),
    },
    bosstiary: {
      slug: parseCsvList(get('fbos_slug')),
      sideA: parseCsvList(get('fbos_sa')),
      sideB: parseCsvList(get('fbos_sb')),
      populationPct: parseCsvList(get('fbos_pop')),
    },
    quests: {
      slug: parseCsvList(get('fq_slug')),
      onA: parseYnList(get('fq_ya')),
      onB: parseYnList(get('fq_yb')),
      populationPct: parseCsvList(get('fq_pop')),
    },
  }
}

function pruneEmptyTab<T extends Record<string, string[] | undefined>>(tab: T): T {
  const out = { ...tab }
  for (const k of Object.keys(out)) {
    const key = k as keyof T
    const v = out[key]
    if (!v?.length) delete out[key]
  }
  return out
}

function normalizeFilters(f: CompareAllTabFilters): CompareAllTabFilters {
  return {
    achievements: pruneEmptyTab(f.achievements),
    bestiary: pruneEmptyTab(f.bestiary),
    bosstiary: pruneEmptyTab(f.bosstiary),
    quests: pruneEmptyTab(f.quests),
  }
}

/** Merge API search params / record into compare UI state. */
export function compareStateFromSearchParams(
  raw: Readonly<Record<string, string | string[] | undefined>>,
): ComparePageUrlState {
  const get = (k: string): string | undefined => {
    const v = raw[k]
    if (typeof v === 'string') return v
    if (Array.isArray(v) && typeof v[0] === 'string') return v[0]
    return undefined
  }

  const tabRaw = get('tab')?.trim()
  const tab: CompareTab =
    tabRaw && TAB_SET.has(tabRaw) ? (tabRaw as CompareTab) : COMPARE_URL_DEFAULTS.tab

  return {
    tab,
    achievementSort: parseSortPair(
      get('ach_col'),
      get('ach_dir'),
      ACH_COL,
      COMPARE_URL_DEFAULTS.achievementSort,
    ),
    bestiarySort: parseSortPair(
      get('best_col'),
      get('best_dir'),
      HUNT_COL,
      COMPARE_URL_DEFAULTS.bestiarySort,
    ),
    bosstiarySort: parseSortPair(
      get('boss_col'),
      get('boss_dir'),
      HUNT_COL,
      COMPARE_URL_DEFAULTS.bosstiarySort,
    ),
    questSort: parseSortPair(
      get('quest_col'),
      get('quest_dir'),
      QUEST_COL,
      COMPARE_URL_DEFAULTS.questSort,
    ),
    filters: normalizeFilters(filtersFromSearchParams(get)),
  }
}

function appendIfDiff(
  p: URLSearchParams,
  key: string,
  value: string,
  defaultValue: string,
) {
  if (value !== defaultValue) p.set(key, value)
}

function appendCsvIfAny(p: URLSearchParams, key: string, xs: string[] | undefined) {
  const s = serializeCsvList(xs)
  if (s) p.set(key, s)
}

function serializeFilters(p: URLSearchParams, f: CompareAllTabFilters) {
  const a = f.achievements
  appendCsvIfAny(p, 'fach_id', a.achievementId)
  appendCsvIfAny(p, 'fach_cat', a.category)
  appendCsvIfAny(p, 'fach_ya', a.onA)
  appendCsvIfAny(p, 'fach_yb', a.onB)
  appendCsvIfAny(p, 'fach_avail', a.availability)
  appendCsvIfAny(p, 'fach_pop', a.populationPct)
  appendCsvIfAny(p, 'fach_cohort', a.coOccurrencePct)

  const b = f.bestiary
  appendCsvIfAny(p, 'fbst_slug', b.slug)
  appendCsvIfAny(p, 'fbst_sa', b.sideA)
  appendCsvIfAny(p, 'fbst_sb', b.sideB)
  appendCsvIfAny(p, 'fbst_pop', b.populationPct)

  const s = f.bosstiary
  appendCsvIfAny(p, 'fbos_slug', s.slug)
  appendCsvIfAny(p, 'fbos_sa', s.sideA)
  appendCsvIfAny(p, 'fbos_sb', s.sideB)
  appendCsvIfAny(p, 'fbos_pop', s.populationPct)

  const q = f.quests
  appendCsvIfAny(p, 'fq_slug', q.slug)
  appendCsvIfAny(p, 'fq_ya', q.onA)
  appendCsvIfAny(p, 'fq_yb', q.onB)
  appendCsvIfAny(p, 'fq_pop', q.populationPct)
}

/** Stable query string for compare pages; omits values equal to defaults. */
export function serializeCompareUrlState(state: ComparePageUrlState): URLSearchParams {
  const p = new URLSearchParams()
  const d = COMPARE_URL_DEFAULTS

  appendIfDiff(p, 'tab', state.tab, d.tab)

  appendIfDiff(p, 'ach_col', state.achievementSort.column, d.achievementSort.column)
  appendIfDiff(p, 'ach_dir', state.achievementSort.direction, d.achievementSort.direction)

  appendIfDiff(p, 'best_col', state.bestiarySort.column, d.bestiarySort.column)
  appendIfDiff(p, 'best_dir', state.bestiarySort.direction, d.bestiarySort.direction)

  appendIfDiff(p, 'boss_col', state.bosstiarySort.column, d.bosstiarySort.column)
  appendIfDiff(p, 'boss_dir', state.bosstiarySort.direction, d.bosstiarySort.direction)

  appendIfDiff(p, 'quest_col', state.questSort.column, d.questSort.column)
  appendIfDiff(p, 'quest_dir', state.questSort.direction, d.questSort.direction)

  serializeFilters(p, state.filters)

  return p
}

/** Canonical query string for comparisons (sorted keys). */
export function compareUrlQuerySignature(sp: URLSearchParams): string {
  return [...sp.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&')
}

export function comparePathWithQuery(
  characterAId: string,
  characterBId: string | null | undefined,
  state: ComparePageUrlState,
): string {
  const path = compareCharactersPath(characterAId, characterBId ?? undefined)
  const qs = serializeCompareUrlState(state)
  const s = compareUrlQuerySignature(qs)
  return s ? `${path}?${s}` : path
}

/** True if any sort-related query key is present (skip auto solo/duo sort reset). */
export function compareUrlHasSortParams(
  raw: Readonly<Record<string, string | string[] | undefined>>,
): boolean {
  const sortKeys = [
    'ach_col',
    'ach_dir',
    'best_col',
    'best_dir',
    'boss_col',
    'boss_dir',
    'quest_col',
    'quest_dir',
  ] as const
  return sortKeys.some((k) => {
    const v = raw[k]
    if (typeof v === 'string') return v.length > 0
    if (Array.isArray(v)) return v.some(Boolean)
    return false
  })
}

export function filtersDeepEqual(a: CompareAllTabFilters, b: CompareAllTabFilters): boolean {
  return JSON.stringify(normalizeFilters(a)) === JSON.stringify(normalizeFilters(b))
}
