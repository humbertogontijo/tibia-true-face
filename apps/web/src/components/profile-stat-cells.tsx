'use client'

import type { ReactNode } from 'react'
import { ArrowRightLeft } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { Card, CardContent } from '@/components/ui/card'
import { cn } from '@/lib/utils'

export function ProfileStatCell({
  label,
  children,
  className,
}: {
  label: string
  children: ReactNode
  className?: string
}) {
  return (
    <Card className={cn('gap-0 py-0 sm:gap-0 sm:py-0', className)}>
      <CardContent className="px-3 py-2.5 font-sans text-sm">
        <p className="mb-1 text-[0.65rem] leading-none">{label}</p>
        <div className="text-sm leading-snug">{children}</div>
      </CardContent>
    </Card>
  )
}

export function TransferBadge({ transfer }: { transfer: boolean | null | undefined }) {
  const t = useTranslations('profile')
  const tr = transfer === true
  return (
    <span
      className={cn('inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[0.7rem]')}
      title={tr ? t('transferTitleYes') : t('transferTitleNo')}
    >
      <ArrowRightLeft className="h-3 w-3 shrink-0" aria-hidden />
      {tr ? t('transferBadgeYes') : t('transferBadgeNo')}
    </span>
  )
}
