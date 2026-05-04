import Image from 'next/image'
import { getTranslations } from 'next-intl/server'
import { Link } from '@/i18n/navigation'

export default async function Home() {
  const t = await getTranslations('home')
  const tc = await getTranslations('common')

  return (
    <div className="w-full space-y-10 md:space-y-12 lg:space-y-14">
      <section className="fan-surface relative overflow-hidden">
        <div className="relative space-y-7 px-0 py-6 sm:px-4 sm:py-10 md:px-6 md:py-12">
          <p className="text-center font-sans text-xs font-bold uppercase tracking-wider text-muted-foreground md:text-left">
            {t('heroEyebrow')}
          </p>

          <div className="flex flex-col items-center gap-5 text-center sm:gap-6 md:flex-row md:items-center md:justify-center md:gap-10 md:text-left lg:gap-12">
            <Image
              src="/logo.gif"
              alt=""
              width={384}
              height={384}
              className="h-48 w-48 shrink-0 object-contain object-center sm:h-56 sm:w-56 md:h-64 md:w-64 lg:h-72 lg:w-72"
              unoptimized
              priority
            />
            <div className="flex min-w-0 flex-col items-center gap-5 md:items-start">
              <h1 className="max-w-3xl text-4xl leading-snug sm:text-5xl md:text-6xl">{t('title')}</h1>
              <p className="max-w-2xl text-base text-muted-foreground sm:text-lg">{t('subtitle')}</p>
              <p className="max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
                {t('hintBrowse')}
              </p>
              <p className="text-sm sm:text-base">
                <Link
                  href="/account#add-character"
                  className="font-semibold text-primary underline decoration-primary/40 underline-offset-4 transition-colors hover:text-primary/90"
                >
                  {t('ctaLinkCharacter')}
                </Link>
              </p>
            </div>
          </div>
        </div>
      </section>

      <footer className="mx-auto space-y-3 border-t-4 border-border pt-6 text-center text-sm text-muted-foreground">
        <p className="max-w-3xl text-xs sm:text-sm">{t('dataSourcesLine')}</p>
        <p className="text-xs font-bold uppercase tracking-wider text-accent">{tc('notAffiliated')}</p>
        <p className="mt-2">{t('footerLine')}</p>
      </footer>
    </div>
  )
}
