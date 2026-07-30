import type { Metadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import { PageHeader } from '@/components/page-header'
import { Card, CardContent } from '@/components/ui/card'
import { getMiniWorldChanges } from '@/lib/server/mini-world-changes-cached'
import { MiniWorldChangesList } from './mini-world-changes-list'

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale()
  const t = await getTranslations({ locale, namespace: 'miniWorldChanges' })
  return {
    title: t('metaTitle'),
    description: t('metaDescription'),
  }
}

export default async function MiniWorldChangesPage() {
  const t = await getTranslations('miniWorldChanges')
  const worlds = await getMiniWorldChanges().catch(() => [])

  if (worlds.length === 0) {
    return (
      <div className="mx-auto max-w-screen-lg space-y-8 px-3 py-6 sm:px-5 md:py-10">
        <PageHeader
          eyebrow={t('eyebrow')}
          title={t('title')}
          description={t('description')}
        />
        <Card>
          <CardContent className="space-y-2 py-8 text-center sm:py-10">
            <h2 className="font-mono text-lg font-bold uppercase">{t('emptyTitle')}</h2>
            <p className="text-sm text-muted-foreground">{t('emptyBody')}</p>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-screen-lg space-y-8 px-3 py-6 sm:px-5 md:py-10">
      <PageHeader
        eyebrow={t('eyebrow')}
        title={t('title')}
        description={t('description')}
      />
      <MiniWorldChangesList worlds={worlds} />
    </div>
  )
}
