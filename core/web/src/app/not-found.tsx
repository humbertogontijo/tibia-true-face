import { getTranslations } from 'next-intl/server'
import { Link } from '@/i18n/navigation'

export default async function NotFound() {
  const t = await getTranslations('characterPublic')
  return (
    <div className="mx-auto max-w-lg space-y-4 text-center">
      <h1 className="font-sans text-2xl font-bold text-primary">{t('notFoundTitle')}</h1>
      <p className="text-muted-foreground">{t('notFoundDescription')}</p>
      <Link href="/" className="inline-block font-medium text-primary underline-offset-4 hover:underline">
        {t('backHome')}
      </Link>
    </div>
  )
}
