'use client'

import { useTranslations } from 'next-intl'
import { CompareSubjectSearchInput } from '@/components/compare-subject-search-input'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { FieldDescription } from '@/components/ui/field'
import { cn } from '@/lib/utils'

export type ComparePickerProps = {
  aId: string | null
  bId: string | null
  onAIdChange: (id: string | null) => void
  onBIdChange: (id: string | null) => void
  onCompare: () => void
  /** When set, character A is fixed (modal / menu flow). */
  fixedA?: { id: string; name: string } | null
  compareDisabled?: boolean
  /** Omit card chrome when embedded in a dialog. */
  variant?: 'card' | 'plain'
  className?: string
}

export function ComparePicker({
  aId,
  bId,
  onAIdChange,
  onBIdChange,
  onCompare,
  fixedA = null,
  compareDisabled,
  variant = 'card',
  className,
}: ComparePickerProps) {
  const t = useTranslations('comparePage')
  const tc = useTranslations('charSearch')

  const effectiveAId = fixedA?.id ?? aId
  const disabled = compareDisabled ?? !effectiveAId

  const fields = (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-end">
      <div className="grid min-w-0 flex-1 gap-4 sm:grid-cols-2">
        {fixedA ? (
          <div className="space-y-2">
            <p className="text-sm font-medium leading-none">{t('labelA')}</p>
            <FieldDescription className="text-sm text-foreground">
              {fixedA.name}
            </FieldDescription>
          </div>
        ) : (
          <CompareSubjectSearchInput
            label={t('labelA')}
            valueId={aId}
            onValueIdChange={onAIdChange}
            placeholder={tc('placeholder')}
          />
        )}
        <CompareSubjectSearchInput
          label={t('labelBOptional')}
          valueId={bId}
          onValueIdChange={onBIdChange}
          placeholder={tc('placeholder')}
        />
      </div>
      <Button
        type="button"
        onClick={onCompare}
        disabled={disabled}
        size="lg"
        className="w-full shrink-0 lg:w-auto"
      >
        {bId ? t('compare') : t('compareCatalog')}
      </Button>
    </div>
  )

  if (variant === 'plain') {
    return <div className={cn(className)}>{fields}</div>
  }

  return (
    <Card className={cn('relative z-30 overflow-visible', className)}>
      <CardHeader>
        <CardTitle className="text-xl font-bold">{t('cardTitle')}</CardTitle>
        <CardDescription>{t('cardDescription')}</CardDescription>
      </CardHeader>
      <CardContent>{fields}</CardContent>
    </Card>
  )
}
