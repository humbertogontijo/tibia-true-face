import type { Metadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import {
  getBossChancesForWorld,
  getBossChancesWorlds,
} from '@/lib/server/boss-chances-cached'
import { emptyDailyBoosts, getDailyBoosts } from '@/lib/server/boosts-cached'
import { getMiniWorldChanges } from '@/lib/server/mini-world-changes-cached'
import {
  emptyObserverCoverage,
  getObserverCoverage,
} from '@/lib/server/observer-coverage-cached'
import { getRaids } from '@/lib/server/raids-cached'
import { parseWorldTab } from '../world-tabs'
import { WorldsView } from '../worlds-view'

type Props = {
  params: Promise<{ world: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { world: raw } = await props.params
  const world = decodeURIComponent(raw)
  const locale = await getLocale()
  const t = await getTranslations({ locale, namespace: 'worlds' })
  return {
    title: t('metaTitleWithWorld', { world }),
    description: t('metaDescriptionWithWorld', { world }),
  }
}

export default async function WorldsWorldPage(props: Props) {
  const [{ world: raw }, sp] = await Promise.all([props.params, props.searchParams])
  const world = decodeURIComponent(raw)

  const [bossWorlds, mwcWorlds, raidWorlds, boosts, coverage, bossChances] =
    await Promise.all([
      getBossChancesWorlds().catch(() => [] as string[]),
      getMiniWorldChanges().catch(() => []),
      getRaids().catch(() => []),
      getDailyBoosts().catch(() => emptyDailyBoosts()),
      getObserverCoverage().catch(() => emptyObserverCoverage()),
      getBossChancesForWorld(world).catch(() => null),
    ])

  const worldNames = [
    ...new Set([
      ...bossWorlds,
      ...mwcWorlds.map((w) => w.worldName),
      ...raidWorlds.map((w) => w.worldName),
      ...coverage.coveredWorlds,
      ...coverage.raidCoveredWorlds,
      world,
    ]),
  ].sort((a, b) => a.localeCompare(b))

  return (
    <WorldsView
      worldNames={worldNames}
      selectedWorld={world}
      initialTab={parseWorldTab(sp.tab)}
      mwcWorlds={mwcWorlds}
      raidWorlds={raidWorlds}
      boosts={boosts}
      coverage={coverage}
      bossChances={bossChances}
    />
  )
}
