import type { Metadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import { emptyDailyBoosts, getDailyBoosts } from '@/lib/server/boosts-cached'
import { getBossChancesWorlds } from '@/lib/server/boss-chances-cached'
import { getMiniWorldChanges } from '@/lib/server/mini-world-changes-cached'
import {
  emptyObserverCoverage,
  getObserverCoverage,
} from '@/lib/server/observer-coverage-cached'
import { getRaids } from '@/lib/server/raids-cached'
import { parseWorldTab } from './world-tabs'
import { WorldsView } from './worlds-view'

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale()
  const t = await getTranslations({ locale, namespace: 'worlds' })
  return {
    title: t('metaTitle'),
    description: t('metaDescription'),
  }
}

export default async function WorldsPage(props: Props) {
  const sp = await props.searchParams
  const [bossWorlds, mwcWorlds, raidWorlds, boosts, coverage] = await Promise.all([
    getBossChancesWorlds().catch(() => [] as string[]),
    getMiniWorldChanges().catch(() => []),
    getRaids().catch(() => []),
    getDailyBoosts().catch(() => emptyDailyBoosts()),
    getObserverCoverage().catch(() => emptyObserverCoverage()),
  ])

  const worldNames = [
    ...new Set([
      ...bossWorlds,
      ...mwcWorlds.map((w) => w.worldName),
      ...raidWorlds.map((w) => w.worldName),
      ...coverage.coveredWorlds,
      ...coverage.raidCoveredWorlds,
    ]),
  ].sort((a, b) => a.localeCompare(b))

  return (
    <WorldsView
      worldNames={worldNames}
      selectedWorld={null}
      initialTab={parseWorldTab(sp.tab)}
      mwcWorlds={mwcWorlds}
      raidWorlds={raidWorlds}
      boosts={boosts}
      coverage={coverage}
      bossChances={null}
    />
  )
}
