import type { Metadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import { getBossChancesWorlds } from '@/lib/server/boss-chances-cached'
import { BossesEmpty } from './bosses-empty'
import { BossesHub } from './bosses-hub-client'

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale()
  const t = await getTranslations({ locale, namespace: 'bossTracker' })
  return {
    title: t('hubMetaTitle'),
    description: t('hubMetaDescription'),
  }
}

export default async function BossesIndexPage() {
  const worlds = await getBossChancesWorlds().catch(() => [] as string[])
  if (worlds.length === 0) {
    const t = await getTranslations('bossTracker')
    return <BossesEmpty title={t('noDataTitle')} message={t('noDataBody')} />
  }
  return <BossesHub worlds={worlds} />
}
