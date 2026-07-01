'use client'

import { useMemo, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Link } from '@/i18n/navigation'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import {
  Field,
  FieldDescription,
  FieldLabel,
  FieldTitle,
} from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { ScrollArea } from '@/components/ui/scroll-area'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { BossCheckTimers } from './boss-check-timers'

export function BossesHub({ worlds }: { worlds: string[] }) {
  const t = useTranslations('bossTracker')
  const sorted = useMemo(() => [...worlds].sort((a, b) => a.localeCompare(b)), [worlds])
  const defaultPick = sorted.includes('Antica') ? 'Antica' : (sorted[0] ?? '')
  const [pick, setPick] = useState(defaultPick)
  const [filter, setFilter] = useState('')
  const q = filter.trim().toLowerCase()

  const filtered = useMemo(
    () => sorted.filter((w) => w.toLowerCase().includes(q)),
    [sorted, q],
  )

  return (
    <div className="mx-auto max-w-screen-lg space-y-8 px-3 py-6 sm:px-5 md:py-10">
      <PageHeader eyebrow={t('hubEyebrow')} title={t('hubTitle')} description={t('hubDescription')} />

      <BossCheckTimers />

      <Field orientation="vertical" className="gap-3 font-sans sm:max-w-md">
        <FieldLabel
          className="text-xs font-bold uppercase text-muted-foreground"
          htmlFor="boss-world-search"
        >
          {t('hubFilterLabel')}
        </FieldLabel>
        <Input
          id="boss-world-search"
          type="search"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder={t('hubFilterPlaceholder')}
          autoComplete="off"
          className="w-full"
        />
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Select value={pick || defaultPick} onValueChange={setPick}>
            <SelectTrigger id="boss-world-quick" className="w-full sm:flex-1" aria-label={t('worldLabel')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {sorted.map((w) => (
                <SelectItem key={w} value={w}>
                  {w}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button asChild className="w-full shrink-0 sm:w-auto">
            <Link href={`/bosses/${encodeURIComponent(pick || defaultPick)}`}>{t('hubOpen')}</Link>
          </Button>
        </div>
      </Field>

      <Field orientation="vertical" className="gap-3">
        <FieldTitle className="font-sans text-sm font-semibold text-muted-foreground">{t('worldLabel')}</FieldTitle>
        <ScrollArea className="max-h-[min(70vh,32rem)] pr-3">
          <ul className="grid grid-cols-1 gap-2 pb-1 sm:grid-cols-2">
            {(q ? filtered : sorted).map((w) => (
              <li key={w}>
                <Button
                  asChild
                  variant="outline"
                  size="sm"
                  className="h-auto min-h-9 w-full justify-center py-2 text-center whitespace-normal"
                >
                  <Link href={`/bosses/${encodeURIComponent(w)}`}>{w}</Link>
                </Button>
              </li>
            ))}
          </ul>
        </ScrollArea>
        {(q ? filtered : sorted).length === 0 ? (
          <FieldDescription className="text-center">—</FieldDescription>
        ) : null}
      </Field>
    </div>
  )
}
