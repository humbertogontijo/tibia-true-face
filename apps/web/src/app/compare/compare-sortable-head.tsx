'use client'

import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react'
import { useTranslations } from 'next-intl'
import {
  TableHead,
} from '@/components/ui/table'
import { cn } from '@/lib/utils'
import type { SortDir } from './compare-helpers'

export function CompareSortableHead<K extends string>({
  column,
  sortKey,
  direction,
  onSort,
  label,
  className,
  align = 'start',
}: {
  column: K
  sortKey: K
  direction: SortDir
  onSort: (k: K) => void
  label: string
  className?: string
  align?: 'start' | 'center' | 'end'
}) {
  const t = useTranslations('comparePage')
  const active = sortKey === column
  const ariaSort = active ? (direction === 'asc' ? 'ascending' : 'descending') : 'none'
  const ariaLabel = active
    ? direction === 'asc'
      ? t('sortColumnActiveAsc', { column: label })
      : t('sortColumnActiveDesc', { column: label })
    : t('sortColumnInactive', { column: label })

  const alignCls =
    align === 'center' ? 'justify-center' : align === 'end' ? 'justify-end' : 'justify-start'

  return (
    <TableHead
      scope="col"
      aria-sort={ariaSort}
      className={cn(
        className,
        align === 'center' && 'text-center',
        align === 'end' && '!text-end',
      )}
    >
      <button
        type="button"
        onClick={() => onSort(column)}
        className={cn(
          '-mx-1 inline-flex max-w-full min-w-0 items-center gap-1.5 rounded-md px-1 py-0.5 font-medium hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          alignCls,
          align === 'center' && 'w-full',
          align === 'end' && 'ml-auto',
        )}
        aria-label={ariaLabel}
      >
        <span className="min-w-0 truncate">{label}</span>
        <span className="inline-flex size-4 shrink-0 items-center justify-center text-muted-foreground">
          {!active ? (
            <ChevronsUpDown className="size-3.5 opacity-60" aria-hidden />
          ) : direction === 'asc' ? (
            <ArrowUp className="size-3.5" aria-hidden />
          ) : (
            <ArrowDown className="size-3.5" aria-hidden />
          )}
        </span>
      </button>
    </TableHead>
  )
}
