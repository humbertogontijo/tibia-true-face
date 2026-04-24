import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import {
  getBossChancesForWorld,
  getBossChancesWorlds,
} from '@/lib/server/boss-chances-cached'
import { BossTrackerView } from '../boss-tracker-view'

type Props = { params: Promise<{ world: string }> }

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { world: raw } = await props.params
  const world = decodeURIComponent(raw)
  const t = await getTranslations('bossTracker')
  return {
    title: t('metaTitle', { world }),
    description: t('metaDescription', { world }),
  }
}

export default async function BossesWorldPage(props: Props) {
  const { world: raw } = await props.params
  const world = decodeURIComponent(raw)
  const [worlds, chances] = await Promise.all([
    getBossChancesWorlds().catch(() => [] as string[]),
    getBossChancesForWorld(world),
  ])
  if (!chances) {
    notFound()
  }
  return (
    <BossTrackerView
      world={world}
      worlds={worlds}
      initialChances={chances}
    />
  )
}
