'use client'

import * as React from 'react'
import { Check, Globe } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import { usePathname, useRouter } from '@/i18n/navigation'
import { routing } from '@/i18n/routing'
import { buttonVariants } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'

export function AppPreferencesMenu({ className }: { className?: string }) {
  const tNav = useTranslations('nav')
  const tLocaleNames = useTranslations('localeNames')
  const [mounted, setMounted] = React.useState(false)
  const locale = useLocale()
  const router = useRouter()
  const pathname = usePathname()

  React.useEffect(() => {
    setMounted(true)
  }, [])

  return (
    <div className={cn('shrink-0', className)}>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger
          type="button"
          className={cn(
            buttonVariants({ variant: 'outline', size: 'icon' }),
            'size-11 shrink-0',
          )}
          aria-label={tNav('sectionLanguage')}
          aria-haspopup="menu"
          disabled={!mounted}
        >
          <Globe className="h-5 w-5" />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          side="bottom"
          sideOffset={4}
          className="z-[1100] min-w-[14rem]"
        >
          <DropdownMenuLabel className="px-2 py-1.5 text-xs font-bold uppercase tracking-wide text-muted-foreground">
            {tNav('sectionLanguage')}
          </DropdownMenuLabel>
          {routing.locales.map((loc) => (
            <DropdownMenuItem
              key={loc}
              className="flex items-center justify-between gap-2"
              onClick={() => router.replace(pathname, { locale: loc })}
            >
              <span>{tLocaleNames(loc)}</span>
              {locale === loc ? (
                <Check className="size-4 shrink-0 text-primary" aria-hidden />
              ) : (
                <span className="size-4 shrink-0" aria-hidden />
              )}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
