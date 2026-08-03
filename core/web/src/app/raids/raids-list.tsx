'use client'

import { useLocale, useTranslations } from 'next-intl'
import type { RaidWorldDto } from '@/lib/server/raids-cached'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

function formatWhen(iso: string | null, locale: string, fallback: string): string {
  if (!iso) return fallback
  try {
    return new Intl.DateTimeFormat(locale, {
      dateStyle: 'medium',
      timeStyle: 'short',
      hour12: false,
    }).format(new Date(iso))
  } catch {
    return iso
  }
}

export function RaidsList({
  worlds,
  filterWorld = null,
}: {
  worlds: RaidWorldDto[]
  filterWorld?: string | null
}) {
  const t = useTranslations('raids')
  const locale = useLocale()
  const key = filterWorld?.trim().toLowerCase() || null

  const rows = worlds
    .filter((w) => (key ? w.worldName.toLowerCase() === key : true))
    .flatMap((w) =>
      w.announcements.length > 0
        ? w.announcements.map((a) => ({
            worldName: w.worldName,
            ...a,
            observedAt: w.observedAt,
          }))
        : key
          ? [
              {
                worldName: w.worldName,
                raidId: `${w.worldName}-empty`,
                announcementDate: '',
                startDate: '',
                areaName: '',
                subareaName: '',
                ruleIds: [] as string[],
                observedAt: w.observedAt,
                empty: true as const,
              },
            ]
          : [],
    )
    .sort((a, b) => {
      const byWorld = a.worldName.localeCompare(b.worldName)
      if (byWorld !== 0) return byWorld
      return (a.startDate || '').localeCompare(b.startDate || '')
    })

  if (rows.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">
        {filterWorld ? t('emptyFiltered', { world: filterWorld }) : t('emptyBody')}
      </p>
    )
  }

  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t('world')}</TableHead>
            <TableHead>{t('area')}</TableHead>
            <TableHead>{t('subarea')}</TableHead>
            <TableHead>{t('announced')}</TableHead>
            <TableHead>{t('starts')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={`${r.worldName}-${r.raidId}-${r.startDate}`}>
              <TableCell className="font-semibold">{r.worldName}</TableCell>
              {'empty' in r && r.empty ? (
                <TableCell colSpan={4} className="text-sm text-muted-foreground">
                  {t('noActive')}
                </TableCell>
              ) : (
                <>
                  <TableCell className="text-sm">{r.areaName || '—'}</TableCell>
                  <TableCell className="text-sm">{r.subareaName || '—'}</TableCell>
                  <TableCell className="whitespace-nowrap text-sm tabular-nums">
                    {formatWhen(r.announcementDate, locale, '—')}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-sm tabular-nums">
                    {formatWhen(r.startDate, locale, '—')}
                  </TableCell>
                </>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
