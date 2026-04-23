'use client'

import * as React from 'react'
import { Check, Globe, Moon, Sun } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import { useTheme } from 'next-themes'
import { Menu } from '@base-ui/react/menu'
import { usePathname, useRouter } from '@/i18n/navigation'
import { routing } from '@/i18n/routing'
import { buttonVariants } from '@/components/ui/button'
import { menuItemClass } from '@/components/meatball-menu'
import { cn } from '@/lib/utils'

export function AppPreferencesMenu({ className }: { className?: string }) {
  const tNav = useTranslations('nav')
  const tTheme = useTranslations('theme')
  const tLocaleNames = useTranslations('localeNames')
  const { setTheme, resolvedTheme } = useTheme()
  const [mounted, setMounted] = React.useState(false)
  const locale = useLocale()
  const router = useRouter()
  const pathname = usePathname()

  React.useEffect(() => {
    setMounted(true)
  }, [])

  const isDark = resolvedTheme === 'dark'

  return (
    <div className={cn('shrink-0', className)}>
      <Menu.Root modal={false}>
        <Menu.Trigger
          type="button"
          className={cn(
            buttonVariants({ variant: 'outline', size: 'icon' }),
            'size-11 shrink-0',
          )}
          aria-label={tNav('appearanceLanguage')}
          disabled={!mounted}
        >
          <Globe className="h-5 w-5" />
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner
            side="bottom"
            align="end"
            sideOffset={4}
            positionMethod="fixed"
            className="z-[1100] outline-none"
          >
            <Menu.Popup
              className={cn(
                'z-[1100] min-w-[14rem] overflow-hidden rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-lg',
                'origin-[var(--transform-origin)] outline-none',
              )}
            >
              <div className="px-2 py-1.5 text-xs font-bold uppercase tracking-wide text-muted-foreground">
                {tNav('sectionTheme')}
              </div>
              <Menu.Item
                className={cn(menuItemClass, 'flex items-center justify-between gap-2')}
                onClick={() => setTheme('light')}
              >
                <span className="flex items-center gap-2">
                  <Sun className="size-4 text-amber-500/90" />
                  {tTheme('modeLight')}
                </span>
                {mounted && !isDark ? (
                  <Check className="size-4 shrink-0 text-primary" aria-hidden />
                ) : (
                  <span className="size-4 shrink-0" aria-hidden />
                )}
              </Menu.Item>
              <Menu.Item
                className={cn(menuItemClass, 'flex items-center justify-between gap-2')}
                onClick={() => setTheme('dark')}
              >
                <span className="flex items-center gap-2">
                  <Moon className="size-4 text-muted-foreground" />
                  {tTheme('modeDark')}
                </span>
                {mounted && isDark ? (
                  <Check className="size-4 shrink-0 text-primary" aria-hidden />
                ) : (
                  <span className="size-4 shrink-0" aria-hidden />
                )}
              </Menu.Item>

              <div
                className="my-1 h-px bg-border"
                role="separator"
                aria-hidden
              />

              <div className="px-2 py-1.5 text-xs font-bold uppercase tracking-wide text-muted-foreground">
                {tNav('sectionLanguage')}
              </div>
              {routing.locales.map((loc) => (
                <Menu.Item
                  key={loc}
                  className={cn(menuItemClass, 'flex items-center justify-between gap-2')}
                  onClick={() => router.replace(pathname, { locale: loc })}
                >
                  <span>{tLocaleNames(loc)}</span>
                  {locale === loc ? (
                    <Check className="size-4 shrink-0 text-primary" aria-hidden />
                  ) : (
                    <span className="size-4 shrink-0" aria-hidden />
                  )}
                </Menu.Item>
              ))}
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
    </div>
  )
}
