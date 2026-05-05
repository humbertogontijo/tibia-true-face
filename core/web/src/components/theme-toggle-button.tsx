'use client'

import * as React from 'react'
import { Moon, Sun } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useTheme } from 'next-themes'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export function ThemeToggleButton({
  className,
  layout = 'icon',
}: {
  className?: string
  /** Full-width labeled row (e.g. mobile nav). */
  layout?: 'icon' | 'bar'
}) {
  const t = useTranslations('theme')
  const { setTheme, resolvedTheme } = useTheme()
  const [mounted, setMounted] = React.useState(false)

  React.useEffect(() => {
    setMounted(true)
  }, [])

  const isDark = resolvedTheme === 'dark'
  const label = mounted ? (isDark ? t('light') : t('dark')) : t('toggle')

  const icon = !mounted ? (
    <Sun className="h-5 w-5 opacity-30" aria-hidden />
  ) : isDark ? (
    <Sun className="h-5 w-5" aria-hidden />
  ) : (
    <Moon className="h-5 w-5" aria-hidden />
  )

  return (
    <Button
      type="button"
      variant={layout === 'bar' ? 'secondary' : 'outline'}
      size={layout === 'bar' ? 'default' : 'icon'}
      className={
        layout === 'bar'
          ? cn(
              'h-11 min-h-0 w-full shrink-0 justify-center gap-2 rounded-sm px-4 font-bold uppercase tracking-wide',
              className,
            )
          : cn('size-11 shrink-0', className)
      }
      onClick={() => setTheme(isDark ? 'light' : 'dark')}
      disabled={!mounted}
      aria-label={label}
    >
      {icon}
      {layout === 'bar' ? <span>{label}</span> : null}
    </Button>
  )
}
