'use client'

import type { ReactNode } from 'react'
import { ArrowRightLeft } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { cn } from '@/lib/utils'

export function ProfileStatCell({
  label,
  children,
  className,
}: {
  label: string
  children: ReactNode
  /** Merges with default shell; pass e.g. `auctionStatShell.green` for tinted panels. */
  className?: string
}) {
  return (
    <div
      className={cn(
        'rounded-md border border-border/70 bg-card/60 px-3 py-2.5 shadow-sm',
        className,
      )}
    >
      <p className="text-[0.65rem] font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <div className="mt-1 text-sm font-medium leading-snug text-foreground">{children}</div>
    </div>
  )
}

export function TransferBadge({ transfer }: { transfer: boolean | null | undefined }) {
  const t = useTranslations('profile')
  const tr = transfer === true
  return (
    <span
      className={cn(
        'inline-flex items-center gap-0.5 rounded border px-1.5 py-0.5 text-[0.7rem] font-semibold',
        tr
          ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-400'
          : 'border-border/60 bg-muted/40 text-muted-foreground',
      )}
      title={tr ? t('transferTitleYes') : t('transferTitleNo')}
    >
      <ArrowRightLeft className="h-3 w-3" aria-hidden />
      {tr ? t('transferBadgeYes') : t('transferBadgeNo')}
    </span>
  )
}
