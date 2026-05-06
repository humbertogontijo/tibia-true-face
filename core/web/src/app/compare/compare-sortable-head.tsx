'use client'

import type * as React from 'react'
import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { TableHead } from '@/components/ui/table'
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
  columnFilter = null,
}: {
  column: K
  sortKey: K
  direction: SortDir
  onSort: (k: K) => void
  label: string
  className?: string
  align?: 'start' | 'center' | 'end'
  columnFilter?: React.ReactNode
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
      <div
        className={cn(
          'flex min-w-0 items-center gap-0.5',
          align === 'center' && 'justify-center',
          align === 'end' && 'justify-end',
        )}
      >
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => onSort(column)}
          className={cn(
            '-mx-1 h-auto min-w-0 max-w-[calc(100%-2rem)] flex-1 gap-1.5 px-1 py-0.5 font-medium',
            alignCls,
            align === 'center' && 'justify-center',
            align === 'end' && 'justify-end',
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
        </Button>
        {columnFilter}
      </div>
    </TableHead>
  )
}
