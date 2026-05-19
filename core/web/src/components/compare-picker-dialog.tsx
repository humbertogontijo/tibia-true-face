'use client'

import { useCallback, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { ComparePicker } from '@/components/compare-picker'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { getPathname } from '@/i18n/navigation'
import { compareCharactersPath } from '@/lib/routes'
import { cn } from '@/lib/utils'

export type ComparePickerDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  fixedSubject: { id: string; name: string }
}

export function ComparePickerDialog({
  open,
  onOpenChange,
  fixedSubject,
}: ComparePickerDialogProps) {
  const t = useTranslations('comparePage')
  const tm = useTranslations('menus')
  const locale = useLocale()
  const [bId, setBId] = useState<string | null>(null)

  const openComparisonTab = useCallback(() => {
    const path = compareCharactersPath(fixedSubject.id, bId)
    const href = getPathname({ locale, href: path })
    window.open(href, '_blank', 'noopener,noreferrer')
    onOpenChange(false)
    setBId(null)
  }, [bId, fixedSubject.id, locale, onOpenChange])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(
          'max-w-[min(100vw-2rem,40rem)] gap-4 sm:rounded-lg',
          '[&>button.absolute]:hidden',
        )}
      >
        <DialogHeader className="text-left">
          <DialogTitle>{tm('compareWithOther')}</DialogTitle>
          <DialogDescription>{t('modalDescription')}</DialogDescription>
        </DialogHeader>
        <ComparePicker
          variant="plain"
          aId={fixedSubject.id}
          bId={bId}
          onAIdChange={() => {}}
          onBIdChange={setBId}
          onCompare={openComparisonTab}
          fixedA={fixedSubject}
        />
      </DialogContent>
    </Dialog>
  )
}
