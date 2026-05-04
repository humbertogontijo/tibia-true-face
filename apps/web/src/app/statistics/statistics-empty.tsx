import { getTranslations } from 'next-intl/server'
import { PageHeader } from '@/components/page-header'

export async function StatisticsEmpty() {
  const t = await getTranslations('statisticsPage')
  return (
    <div className="space-y-4">
      <PageHeader eyebrow={t('eyebrow')} title={t('title')} description={t('noRun')} />
      <p className="max-w-2xl font-sans text-sm leading-relaxed text-muted-foreground">{t('noRunDetail')}</p>
    </div>
  )
}
