import Image from 'next/image'
import { getTranslations } from 'next-intl/server'
import { GitCompare, Globe, Heart, Swords, Users } from 'lucide-react'
import { Link } from '@/i18n/navigation'
import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export default async function Home() {
  const t = await getTranslations('home')
  const tc = await getTranslations('common')

  const quests = [
    {
      href: '/account#your-characters' as const,
      icon: Users,
      title: t('quests.linkChars.title'),
      blurb: t('quests.linkChars.blurb'),
      cta: t('quests.linkChars.cta'),
      variant: 'default' as const,
    },
    {
      href: '/characters' as const,
      icon: Globe,
      title: t('quests.worldSearch.title'),
      blurb: t('quests.worldSearch.blurb'),
      cta: t('quests.worldSearch.cta'),
      variant: 'secondary' as const,
    },
    {
      href: '/compare' as const,
      icon: GitCompare,
      title: t('quests.diffSlugs.title'),
      blurb: t('quests.diffSlugs.blurb'),
      cta: t('quests.diffSlugs.cta'),
      variant: 'outline' as const,
    },
  ] as const

  return (
    <div className="w-full space-y-8 md:space-y-12 lg:space-y-14">
      <section className="fan-surface relative overflow-hidden">
        <div className="absolute left-2 top-2 h-3 w-3 border-l-2 border-t-2 border-accent" aria-hidden />
        <div className="absolute right-2 top-2 h-3 w-3 border-r-2 border-t-2 border-accent" aria-hidden />
        <div className="absolute bottom-2 left-2 h-3 w-3 border-b-2 border-l-2 border-accent" aria-hidden />
        <div className="absolute bottom-2 right-2 h-3 w-3 border-b-2 border-r-2 border-accent" aria-hidden />

        <div className="relative border-b-4 border-border bg-muted/40 px-3 py-2.5 text-center sm:px-4 sm:py-3">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-muted-foreground">
            {t('pressStart')}
          </p>
        </div>

        <div className="relative space-y-6 px-0 py-6 sm:space-y-8 sm:px-4 sm:py-10 md:px-6 md:py-12">
          <div className="flex flex-col items-center gap-5 text-center sm:gap-6 md:flex-row md:items-center md:justify-center md:gap-10 md:text-left lg:gap-12">
            <Image
              src="/logo.gif"
              alt=""
              width={384}
              height={384}
              className="h-52 w-52 shrink-0 object-contain object-center sm:h-64 sm:w-64 md:h-72 md:w-72 lg:h-80 lg:w-80"
              unoptimized
              priority
            />
            <div className="flex min-w-0 flex-col items-center gap-4 md:items-start md:gap-5">
              <h1 className="max-w-4xl text-4xl font-bold leading-snug text-primary sm:text-5xl md:text-6xl">
                {t('title')}
              </h1>
              <p className="max-w-2xl text-muted-foreground text-base sm:text-lg md:text-xl">
                {t('subtitle')}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <Link href="/account#add-character" className={cn(buttonVariants({ size: 'lg' }))}>
              {t('newGame')}
            </Link>
            <Link href="/compare" className={cn(buttonVariants({ variant: 'outline', size: 'lg' }))}>
              {t('versus')}
            </Link>
          </div>

          <div className="mx-auto grid max-w-md grid-cols-3 gap-2 border-2 border-dashed border-border/80 bg-background/60 p-3 text-center text-sm">
            <div>
              <Swords className="mx-auto mb-1 h-5 w-5 text-accent" />
              <span className="font-bold text-foreground">{t('outfits')}</span>
            </div>
            <div>
              <Heart className="mx-auto mb-1 h-5 w-5 text-destructive" />
              <span className="font-bold text-foreground">{t('huntLog')}</span>
            </div>
            <div>
              <Globe className="mx-auto mb-1 h-5 w-5 text-primary" />
              <span className="font-bold text-foreground">{t('bazaar')}</span>
            </div>
          </div>
        </div>
      </section>

      <section aria-labelledby="quests" className="space-y-4">
        <h2
          id="quests"
          className="text-center text-base font-bold uppercase tracking-wide text-muted-foreground sm:text-lg"
        >
          {t('chooseQuest')}
        </h2>
        <ul className="grid gap-4 sm:grid-cols-3">
          {quests.map((item) => (
            <li key={item.title}>
              <div className="fan-surface flex h-full flex-col p-3 transition-transform hover:-translate-y-1 sm:p-4">
                <div className="mb-3 flex items-center gap-2 border-b-2 border-dashed border-border pb-2">
                  <span className="flex h-9 w-9 items-center justify-center border-2 border-border bg-muted text-primary shadow-pixel">
                    <item.icon className="h-4 w-4" aria-hidden />
                  </span>
                  <span className="text-base font-bold leading-tight text-foreground">{item.title}</span>
                </div>
                <p className="mb-4 flex-1 text-muted-foreground">{item.blurb}</p>
                <Link href={item.href} className={cn(buttonVariants({ variant: item.variant }), 'w-full justify-center')}>
                  {item.cta}
                </Link>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <footer className="border-t-4 border-border pt-6 text-center text-sm text-muted-foreground">
        <p className="text-xs font-bold uppercase tracking-wider text-accent">{tc('notAffiliated')}</p>
        <p className="mt-2">{t('footerLine')}</p>
      </footer>
    </div>
  )
}
