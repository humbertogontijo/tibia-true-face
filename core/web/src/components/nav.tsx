'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import { useLocale, useTranslations } from 'next-intl'
import { Check, LogOut, Menu, UserCircle, X } from 'lucide-react'
import { authClient } from '@/lib/auth-client'
import { Link, usePathname, useRouter } from '@/i18n/navigation'
import { routing } from '@/i18n/routing'
import { Button } from '@/components/ui/button'
import { AppPreferencesMenu } from '@/components/app-preferences-menu'
import { ThemeToggleButton } from '@/components/theme-toggle-button'
import { cn } from '@/lib/utils'

const mainNavPaths = [
  { href: '/bazaar' as const, labelKey: 'bazaar' as const },
  { href: '/characters' as const, labelKey: 'characters' as const },
  { href: '/compare' as const, labelKey: 'compare' as const },
  { href: '/statistics' as const, labelKey: 'statistics' as const },
  { href: '/bosses' as const, labelKey: 'bosses' as const },
] as const

const accountHref = '/account' as const

export function Nav() {
  const t = useTranslations('nav')
  const tLocaleNames = useTranslations('localeNames')
  const tc = useTranslations('common')
  const { data: session, isPending } = authClient.useSession()
  const pathname = usePathname()
  const router = useRouter()
  const locale = useLocale()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [mounted, setMounted] = useState(false)

  const accountActive =
    pathname === accountHref || pathname.startsWith(`${accountHref}/`)
  const signInActive = pathname === '/login' || pathname === accountHref
  const registerActive = pathname === '/register'

  useEffect(() => {
    setMobileOpen(false)
  }, [pathname])

  useEffect(() => {
    setMounted(true)
  }, [])

  return (
    <header
      role="banner"
      className={cn(
        'sticky top-0 z-50 border-b-4 border-border shadow-pixel-lg',
        'relative overflow-hidden bg-gradient-to-b from-card via-card to-muted/25',
        'dark:to-muted/15',
        'before:pointer-events-none before:absolute before:inset-x-0 before:top-0 before:z-0 before:h-1 before:bg-gradient-to-r before:from-transparent before:via-primary/35 before:to-transparent',
        'after:pointer-events-none after:absolute after:inset-x-0 after:bottom-0 after:z-0 after:h-px after:bg-gradient-to-r after:from-transparent after:via-border after:to-transparent',
      )}
    >
      <div className="relative z-10 mx-auto flex w-full max-w-screen-2xl items-center justify-between gap-2 px-3 py-3 sm:gap-4 sm:px-5 lg:px-8 xl:px-10">
        <div className="flex min-w-0 flex-1 items-center gap-3 sm:gap-5">
          <Link
            href="/"
            className="group inline-flex min-h-0 shrink-0 items-center gap-3 rounded-sm border-2 border-transparent px-1 py-0.5 font-sans text-2xl font-black leading-none tracking-tight text-primary -outline-offset-2 transition-[border-color,background-color,transform] hover:border-border/70 hover:bg-muted/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring sm:gap-3.5 sm:text-3xl"
          >
            <span className="relative inline-flex h-[2.65em] w-[2.65em] shrink-0 items-center justify-center drop-shadow-[2px_3px_0_rgb(0,0,0,0.12)] dark:drop-shadow-[2px_3px_0_rgb(0,0,0,0.45)]">
              <Image
                src="/logo.gif"
                alt={tc('brandName')}
                width={128}
                height={128}
                className="block h-full w-full object-contain object-center"
                unoptimized
                priority
              />
            </span>
            <span className="inline-flex min-w-0 flex-col items-start gap-0.5 sm:gap-1">
              <span className="inline-flex items-center leading-none drop-shadow-[2px_2px_0_rgb(0,0,0,0.12)] transition-transform group-hover:translate-x-px group-hover:translate-y-px dark:drop-shadow-[2px_2px_0_rgb(0,0,0,0.45)]">
                {tc('brandName')}
              </span>
            </span>
          </Link>

          <nav
            className="hidden min-w-0 flex-1 items-center lg:flex"
            aria-label={t('mainNav')}
          >
            <div
              className={cn(
                'flex max-w-full min-w-0 flex-1 items-center justify-center overflow-x-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
              )}
            >
              <div
                className={cn(
                  'inline-flex w-max max-w-full min-w-0 items-center gap-1 rounded-sm border-2 border-border/80 bg-muted/40 p-1',
                  'shadow-[inset_0_2px_6px_rgb(0,0,0,0.06)]',
                  'dark:border-border/60 dark:bg-muted/25 dark:shadow-[inset_0_2px_10px_rgb(0,0,0,0.35)]',
                )}
              >
                {mainNavPaths.map(({ href, labelKey }) => {
                  const active =
                    pathname === href || pathname.startsWith(`${href}/`)
                  return (
                    <span key={href} className="inline-flex shrink-0 items-center gap-1">
                      <Button
                        asChild
                        variant={active ? 'default' : 'ghost'}
                        size="sm"
                        className={cn(
                          'h-9 min-h-0 shrink-0 rounded-sm px-3 text-sm font-bold uppercase tracking-wide',
                          !active && 'shadow-none',
                        )}
                      >
                        <Link
                          href={href}
                          aria-current={active ? 'page' : undefined}
                        >
                          {t(labelKey)}
                        </Link>
                      </Button>
                    </span>
                  )
                })}
              </div>
            </div>
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <div className="hidden items-center gap-2 sm:gap-3 lg:flex">
            <ThemeToggleButton />
            <AppPreferencesMenu />
            <span className="h-9 w-px bg-border/70" aria-hidden />
          </div>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="size-11 shrink-0 lg:hidden"
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav"
            aria-label={mobileOpen ? t('closeMenu') : t('openMenu')}
            onClick={() => setMobileOpen((o) => !o)}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </Button>
          {!mounted || isPending ? (
            <span className="text-sm tabular-nums text-muted-foreground">…</span>
          ) : (
            <div
              className={cn(
                'items-center gap-1 rounded-sm border-2 border-border/80 bg-muted/40 p-1 shadow-[inset_0_2px_6px_rgb(0,0,0,0.06)]',
                'dark:border-border/60 dark:bg-muted/25 dark:shadow-[inset_0_2px_10px_rgb(0,0,0,0.35)]',
                session?.user ? 'inline-flex' : 'hidden lg:inline-flex',
              )}
            >
              {session?.user ? (
                <>
                  <Button
                    asChild
                    variant={accountActive ? 'default' : 'ghost'}
                    size="icon"
                    className={cn('h-9 w-9 shrink-0 rounded-sm', !accountActive && 'shadow-none')}
                    title={session.user.email}
                  >
                    <Link
                      href={accountHref}
                      aria-current={accountActive ? 'page' : undefined}
                      aria-label={`${t('account')}: ${session.user.email}`}
                    >
                      <UserCircle className="h-5 w-5" aria-hidden />
                    </Link>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="h-9 w-9 shrink-0"
                    title={tc('signOut')}
                    aria-label={tc('signOut')}
                    onClick={() => authClient.signOut()}
                  >
                    <LogOut className="h-4 w-4" aria-hidden />
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    asChild
                    variant={signInActive ? 'default' : 'ghost'}
                    size="sm"
                    className={cn(
                      'h-9 min-h-0 shrink-0 rounded-sm px-3 text-sm font-bold uppercase tracking-wide',
                      !signInActive && 'shadow-none',
                    )}
                  >
                    <Link href="/login" aria-current={signInActive ? 'page' : undefined}>
                      {tc('signIn')}
                    </Link>
                  </Button>
                  <Button
                    asChild
                    variant={registerActive ? 'default' : 'ghost'}
                    size="sm"
                    className={cn(
                      'h-9 min-h-0 shrink-0 rounded-sm px-3 text-sm font-bold uppercase tracking-wide',
                      !registerActive && 'shadow-none',
                    )}
                  >
                    <Link href="/register" aria-current={registerActive ? 'page' : undefined}>
                      {tc('register')}
                    </Link>
                  </Button>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {mobileOpen ? (
        <div
          id="mobile-nav"
          className="relative border-t-4 border-border bg-gradient-to-b from-background to-muted/25 px-3 py-3 dark:to-muted/15 lg:hidden"
        >
          <div
            className="pointer-events-none absolute left-3 top-3 h-2.5 w-2.5 border-l-2 border-t-2 border-accent"
            aria-hidden
          />
          <div
            className="pointer-events-none absolute right-3 top-3 h-2.5 w-2.5 border-r-2 border-t-2 border-accent"
            aria-hidden
          />
          <div
            className="pointer-events-none absolute bottom-3 left-3 h-2.5 w-2.5 border-b-2 border-l-2 border-accent"
            aria-hidden
          />
          <div
            className="pointer-events-none absolute bottom-3 right-3 h-2.5 w-2.5 border-b-2 border-r-2 border-accent"
            aria-hidden
          />

          <nav className="relative flex flex-col gap-2" aria-label={t('mobileNav')}>
            {mainNavPaths.map(({ href, labelKey }) => {
              const active =
                pathname === href || pathname.startsWith(`${href}/`)
              return (
                <Button
                  key={href}
                  asChild
                  variant={active ? 'default' : 'secondary'}
                  className="w-full justify-center rounded-sm font-bold uppercase tracking-wide"
                >
                  <Link
                    href={href}
                    aria-current={active ? 'page' : undefined}
                  >
                    {t(labelKey)}
                  </Link>
                </Button>
              )
            })}
            <div className="mt-3 space-y-3 border-t border-border/60 pt-3">
              <p className="px-0.5 text-xs font-bold uppercase tracking-wide text-muted-foreground">
                {t('sectionLanguage')}
              </p>
              <div className="flex flex-col gap-2">
                {routing.locales.map((loc) => {
                  const active = locale === loc
                  return (
                    <Button
                      key={loc}
                      type="button"
                      variant={active ? 'default' : 'secondary'}
                      className={cn(
                        'flex min-h-[2.75rem] w-full items-center justify-between gap-2 rounded-sm px-4 font-bold uppercase tracking-wide',
                      )}
                      onClick={() => {
                        router.replace(pathname, { locale: loc })
                        setMobileOpen(false)
                      }}
                    >
                      <span>{tLocaleNames(loc)}</span>
                      {active ? (
                        <Check className="size-4 shrink-0 text-primary-foreground" aria-hidden />
                      ) : (
                        <span className="size-4 shrink-0" aria-hidden />
                      )}
                    </Button>
                  )
                })}
              </div>
              <p className="px-0.5 text-xs font-bold uppercase tracking-wide text-muted-foreground">
                {t('sectionTheme')}
              </p>
              <ThemeToggleButton layout="bar" />
            </div>
            <div
              className={cn(
                'mt-3 flex flex-col gap-2 rounded-sm border-2 border-border/80 bg-muted/20 p-3 shadow-pixel sm:p-4',
                'dark:border-border/60 dark:bg-muted/15',
              )}
            >
              {session?.user ? (
                <>
                  <p
                    className="truncate px-0.5 text-center text-xs leading-snug text-muted-foreground"
                    title={session.user.email}
                  >
                    {session.user.email}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      asChild
                      variant={accountActive ? 'default' : 'secondary'}
                      className="w-full justify-center rounded-sm font-bold uppercase tracking-wide"
                    >
                      <Link
                        href={accountHref}
                        aria-current={accountActive ? 'page' : undefined}
                      >
                        {t('account')}
                      </Link>
                    </Button>
                    <Button
                      variant="outline"
                      className="w-full font-bold uppercase tracking-wide"
                      onClick={() => authClient.signOut()}
                    >
                      {tc('signOut')}
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  <Button
                    asChild
                    variant={signInActive ? 'default' : 'secondary'}
                    className="w-full justify-center rounded-sm font-bold uppercase tracking-wide"
                  >
                    <Link href="/login" aria-current={signInActive ? 'page' : undefined}>
                      {tc('signIn')}
                    </Link>
                  </Button>
                  <Button
                    asChild
                    variant={registerActive ? 'default' : 'secondary'}
                    className="w-full justify-center rounded-sm font-bold uppercase tracking-wide"
                  >
                    <Link href="/register" aria-current={registerActive ? 'page' : undefined}>
                      {tc('register')}
                    </Link>
                  </Button>
                </>
              )}
            </div>
          </nav>
        </div>
      ) : null}
    </header>
  )
}
