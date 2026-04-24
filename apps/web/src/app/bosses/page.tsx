import { redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { getBossChancesWorlds } from '@/lib/server/boss-chances-cached'
import { BossesEmpty } from './bosses-empty'

export default async function BossesIndexPage() {
  const worlds = await getBossChancesWorlds().catch(() => [] as string[])
  if (worlds.length === 0) {
    const t = await getTranslations('bossTracker')
    return <BossesEmpty title={t('noDataTitle')} message={t('noDataBody')} />
  }
  const pick =
    worlds.find((w) => w === 'Antica') ?? worlds[0]!
  redirect(`/bosses/${encodeURIComponent(pick)}`)
}
