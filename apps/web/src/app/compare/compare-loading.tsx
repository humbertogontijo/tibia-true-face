'use client'

import { useTranslations } from 'next-intl'

export function CompareLoading() {
  const t = useTranslations('comparePage')
  return <p className="text-muted-foreground animate-pulse">{t('loading')}</p>
}
