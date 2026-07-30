'use client'

import { useLocale, useTranslations } from 'next-intl'
import type { MiniWorldChangeWorldDto } from '@/lib/server/mini-world-changes-cached'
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
      timeZone: 'Europe/Berlin',
    }).format(new Date(iso))
  } catch {
    return iso
  }
}

export function MiniWorldChangesList({ worlds }: { worlds: MiniWorldChangeWorldDto[] }) {
  const t = useTranslations('miniWorldChanges')
  const locale = useLocale()
  const sorted = [...worlds].sort((a, b) => a.worldName.localeCompare(b.worldName))

  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t('world')}</TableHead>
            <TableHead>{t('activeTitles')}</TableHead>
            <TableHead>{t('bootDetectedAt')}</TableHead>
            <TableHead>{t('observedAt')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {sorted.map((w) => (
            <TableRow key={w.worldName}>
              <TableCell className="font-semibold">{w.worldName}</TableCell>
              <TableCell>
                {w.activeTitles.length > 0 ? (
                  <ul className="list-inside list-disc space-y-0.5 text-sm">
                    {w.activeTitles.map((title) => (
                      <li key={title}>{title}</li>
                    ))}
                  </ul>
                ) : (
                  <span className="text-sm text-muted-foreground">{t('noTitles')}</span>
                )}
              </TableCell>
              <TableCell className="whitespace-nowrap text-sm tabular-nums">
                {formatWhen(w.bootDetectedAt, locale, t('unknownBoot'))}
              </TableCell>
              <TableCell className="whitespace-nowrap text-sm tabular-nums text-muted-foreground">
                {formatWhen(w.observedAt, locale, '—')}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
