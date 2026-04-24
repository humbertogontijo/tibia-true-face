'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import { useTranslations } from 'next-intl'
import { Menu, X } from 'lucide-react'
import { authClient } from '@/lib/auth-client'
import { Link, usePathname } from '@/i18n/navigation'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { AppPreferencesMenu } from '@/components/app-preferences-menu'
import { ThemeToggleButton } from '@/components/theme-toggle-button'
import { cn } from '@/lib/utils'

const navPaths = [
  { href: '/account' as const, labelKey: 'account' as const },
  { href: '/characters' as const, labelKey: 'characters' as const },
  { href: '/bazaar' as const, labelKey: 'bazaar' as const },
  { href: '/bosses' as const, labelKey: 'bosses' as const },
  { href: '/compare' as const, labelKey: 'compare' as const },
]

export function Nav() {
  const t = useTranslations('nav')
  const tc = useTranslations('common')
  const { data: session, isPending } = authClient.useSession()
  const pathname = usePathname()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [mounted, setMounted] = useState(false)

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
                {navPaths.map(({ href, labelKey }) => {
                  const active =
                    pathname === href || pathname.startsWith(`${href}/`)
                  return (
                    <Button
                      key={href}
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
                  )
                })}
              </div>
            </div>
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <ThemeToggleButton />
          <AppPreferencesMenu />
          <span className="hidden h-9 w-px bg-border/70 lg:block" aria-hidden />
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="shrink-0 lg:hidden"
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav"
            aria-label={mobileOpen ? t('closeMenu') : t('openMenu')}
            onClick={() => setMobileOpen((o) => !o)}
          >
            {mobileOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </Button>
          {!mounted || isPending ? (
            <span className="text-sm tabular-nums text-muted-foreground">…</span>
          ) : session?.user ? (
            <>
              <span className="hidden max-w-[14rem] truncate text-sm text-muted-foreground lg:inline">
                {session.user.email}
              </span>
              <Button
                variant="outline"
                size="sm"
                className="hidden sm:inline-flex"
                onClick={() => authClient.signOut()}
              >
                {tc('signOut')}
              </Button>
            </>
          ) : (
            <>
              <Button
                asChild
                variant="ghost"
                size="sm"
                className="hidden sm:inline-flex"
              >
                <Link href="/login">{tc('signIn')}</Link>
              </Button>
              <Button asChild size="sm" className="hidden sm:inline-flex">
                <Link href="/register">{tc('register')}</Link>
              </Button>
            </>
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
            {session?.user ? (
              <div className="mb-1">
                <Card className="py-0">
                  <CardContent className="truncate px-3 py-2 text-sm">
                    {session.user.email}
                  </CardContent>
                </Card>
              </div>
            ) : null}
            {navPaths.map(({ href, labelKey }) => {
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
            {!session?.user ? (
              <div className="mt-2 flex flex-col gap-2 border-t-2 border-dashed border-border pt-3">
                <Button asChild variant="outline" className="w-full">
                  <Link href="/login">{tc('signIn')}</Link>
                </Button>
                <Button asChild className="w-full">
                  <Link href="/register">{tc('register')}</Link>
                </Button>
              </div>
            ) : (
              <Button
                variant="outline"
                className="mt-1 w-full"
                onClick={() => authClient.signOut()}
              >
                {tc('signOut')}
              </Button>
            )}
          </nav>
        </div>
      ) : null}
    </header>
  )
}
