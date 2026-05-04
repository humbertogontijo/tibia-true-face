import type { Metadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import {
  type BazaarVocationSlug,
  type PointStatMetric,
  POINT_STAT_METRICS,
  isBazaarVocationSlug,
  pointStatsDistributionResponseSchema,
  pointStatsFiltersResponseSchema,
  pointStatsLeadersResponseSchema,
  pointStatsSummarySchema,
} from '@tibia-true-face/shared'
import { getServerApiOrigin } from '@/lib/server/api-origin'
import { buildStatisticsSearchParams, STATISTICS_LEADER_PAGE_SIZE } from './build-statistics-qs'
import { StatisticsEmpty } from './statistics-empty'
import { StatisticsHub } from './statistics-hub'

function firstQuery(
  sp: Record<string, string | string[] | undefined>,
  key: string,
): string | undefined {
  const v = sp[key]
  if (v === undefined) return undefined
  return Array.isArray(v) ? v[0] : v
}

function parsePointStat(raw: string | undefined): PointStatMetric {
  if (raw && (POINT_STAT_METRICS as readonly string[]).includes(raw)) {
    return raw as PointStatMetric
  }
  return 'achievement'
}

function parseOffset(raw: string | undefined): number {
  const n = Math.floor(Number(raw))
  if (!Number.isFinite(n) || n < 0) return 0
  return Math.min(n, 1_000_000)
}

function allowlisted(value: string | null | undefined, list: string[]): string | null {
  if (value == null || value.trim() === '') return null
  const t = value.trim()
  return list.includes(t) ? t : null
}

function vocationAllowlisted(
  raw: string | null | undefined,
  list: BazaarVocationSlug[],
): BazaarVocationSlug | null {
  const slug = allowlisted(raw, list)
  return slug != null && isBazaarVocationSlug(slug) ? slug : null
}
export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale()
  const t = await getTranslations({ locale, namespace: 'statisticsPage' })
  return {
    title: t('metadataTitle'),
    description: t('metadataDescription'),
  }
}

export default async function StatisticsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const sp = await searchParams
  const base = getServerApiOrigin()
  const stat = parsePointStat(firstQuery(sp, 'stat'))
  const offset = parseOffset(firstQuery(sp, 'offset'))

  const filterRes = await fetch(`${base}/api/statistics/filters`, { cache: 'no-store' })
  if (!filterRes.ok) {
    return <StatisticsEmpty />
  }
  const filterParsed = pointStatsFiltersResponseSchema.safeParse(await filterRes.json())
  if (!filterParsed.success) {
    return <StatisticsEmpty />
  }

  const f = filterParsed.data
  const world = allowlisted(firstQuery(sp, 'world') ?? null, f.worlds)
  const vocation = vocationAllowlisted(firstQuery(sp, 'vocation') ?? null, f.vocations)

  const sumQs = new URLSearchParams()
  if (world) sumQs.set('world', world)
  const leadersQs = new URLSearchParams()
  leadersQs.set('stat', stat)
  leadersQs.set('limit', String(STATISTICS_LEADER_PAGE_SIZE))
  leadersQs.set('offset', String(offset))
  if (world) leadersQs.set('world', world)
  if (vocation) leadersQs.set('vocation', vocation)

  const [sumRes, leadRes, distRes] = await Promise.all([
    fetch(`${base}/api/statistics/summary${sumQs.toString() ? `?${sumQs.toString()}` : ''}`, {
      cache: 'no-store',
    }),
    fetch(`${base}/api/statistics/leaders?${leadersQs.toString()}`, { cache: 'no-store' }),
    fetch(
      `${base}/api/statistics/distribution?${buildStatisticsSearchParams({ stat, world, vocation, offset: 0 })}`,
      { cache: 'no-store' },
    ),
  ])

  if (!sumRes.ok || !leadRes.ok || !distRes.ok) {
    return <StatisticsEmpty />
  }
  const [sumBody, leadBody, distBody] = await Promise.all([
    sumRes.json(),
    leadRes.json(),
    distRes.json(),
  ])
  const sumParsed = pointStatsSummarySchema.safeParse(sumBody)
  const leadParsed = pointStatsLeadersResponseSchema.safeParse(leadBody)
  const distParsed = pointStatsDistributionResponseSchema.safeParse(distBody)
  if (!sumParsed.success || !leadParsed.success || !distParsed.success) {
    return <StatisticsEmpty />
  }

  return (
    <StatisticsHub
      summary={sumParsed.data}
      leaders={leadParsed.data}
      distribution={distParsed.data}
      filters={{
        worlds: f.worlds,
        vocations: f.vocations,
        asOf: f.asOf,
        runId: f.runId,
      }}
      query={{ stat, world, vocation, offset }}
    />
  )
}
