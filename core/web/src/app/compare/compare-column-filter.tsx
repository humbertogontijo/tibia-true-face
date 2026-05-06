'use client'

import { useMemo, useState } from 'react'
import { Filter } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

export type CompareFilterOption = { value: string; label: string }

export function CompareColumnFilter({
  columnLabel,
  options,
  included,
  onIncludedChange,
  align = 'start',
  contentAlign,
}: {
  columnLabel: string
  options: readonly CompareFilterOption[]
  included: string[] | undefined
  onIncludedChange: (next: string[] | undefined) => void
  align?: 'start' | 'center' | 'end'
  /** Dropdown alignment (defaults from `align`). */
  contentAlign?: 'start' | 'end'
}) {
  const t = useTranslations('comparePage')
  const [q, setQ] = useState('')
  const allVals = useMemo(() => new Set(options.map((o) => o.value)), [options])

  const filtered = useMemo(() => {
    const qq = q.trim().toLowerCase()
    if (!qq) return options
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(qq) || o.value.toLowerCase().includes(qq),
    )
  }, [options, q])

  const effective = included === undefined ? allVals : new Set(included)
  const isActive =
    included !== undefined && included.length > 0 && included.length < allVals.size

  const toggle = (value: string) => {
    const base = included === undefined ? new Set(allVals) : new Set(included)
    if (base.has(value)) {
      base.delete(value)
      if (base.size === 0) {
        onIncludedChange(undefined)
        return
      }
    } else {
      base.add(value)
    }
    if (base.size === allVals.size) onIncludedChange(undefined)
    else onIncludedChange([...base])
  }

  const alignBtn =
    align === 'end' ? 'self-end' : align === 'center' ? 'self-center' : 'self-start'

  const menuSide = contentAlign ?? (align === 'end' ? 'end' : 'start')

  return (
    <DropdownMenu
      onOpenChange={(open) => {
        if (!open) setQ('')
      }}
    >
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className={cn('size-7 shrink-0', alignBtn, isActive && 'text-primary')}
          aria-label={t('columnFilterAria', { column: columnLabel })}
        >
          <Filter className="size-3.5" aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-56" align={menuSide} onCloseAutoFocus={(e) => e.preventDefault()}>
        <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
          {t('columnFilterTitle', { column: columnLabel })}
        </DropdownMenuLabel>
        <div className="px-2 pb-1.5">
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t('columnFilterSearch')}
            className="h-8 text-sm"
            aria-label={t('columnFilterSearch')}
          />
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          className="text-xs"
          onSelect={(e) => {
            e.preventDefault()
            onIncludedChange(undefined)
          }}
        >
          {t('columnFilterReset')}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <div className="max-h-60 overflow-y-auto py-1">
          {filtered.map((o) => (
            <DropdownMenuCheckboxItem
              key={o.value}
              className="text-xs"
              checked={effective.has(o.value)}
              onCheckedChange={() => toggle(o.value)}
              onSelect={(e) => e.preventDefault()}
            >
              <span className="min-w-0 truncate">{o.label}</span>
            </DropdownMenuCheckboxItem>
          ))}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
