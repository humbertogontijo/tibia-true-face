'use client'

import { useMemo, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useDomainRarityMetricMap } from '@/components/domain-rarity-population-provider'
import { bazaarRarityTextClass } from '@/lib/bazaarRarityStyle'
import { cn } from '@/lib/utils'
import type { RarityCatalogMetric } from '@tibia-true-face/shared'

export type BazaarCatalogPickItem = { slug: string; name: string }

export function BazaarCatalogMultiSelect(props: {
  id: string
  label: string
  /** Sorted unique slugs (controlled). */
  value: readonly string[]
  onChange: (next: string[]) => void
  items: readonly BazaarCatalogPickItem[]
  searchPlaceholder?: string
  emptyHint?: string
  className?: string
  /** When true, the searchable list starts open (e.g. character edit achievements). */
  defaultExpanded?: boolean
  /** When set, option labels are tinted by global `rarity_catalog` population %. */
  rarityMetric?: RarityCatalogMetric
  /** Precomputed population % by slug (e.g. combined outfit male+female tint). Overrides `rarityMetric`. */
  rarityPopulationMap?: Record<string, number>
  /** Slugs from bazaar snapshot — cannot be deselected in character edit. */
  lockedSlugs?: ReadonlySet<string>
}) {
  const {
    id,
    label,
    value,
    onChange,
    items,
    searchPlaceholder = 'Search by name…',
    emptyHint = 'No matches. Try another search.',
    className,
    defaultExpanded = false,
    rarityMetric,
    rarityPopulationMap,
    lockedSlugs = new Set<string>(),
  } = props
  const metricMap = useDomainRarityMetricMap(
    rarityPopulationMap != null ? undefined : rarityMetric,
  )
  const rarityMap = rarityPopulationMap ?? metricMap
  const t = useTranslations('bazaarCatalog')
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(defaultExpanded)

  const selectedSet = useMemo(() => new Set(value), [value])

  const filtered = useMemo(() => {
    const qq = q.trim().toLowerCase()
    if (!qq) return items
    return items.filter(
      (i) =>
        i.name.toLowerCase().includes(qq) ||
        i.slug.toLowerCase().includes(qq),
    )
  }, [items, q])

  const toggle = (slug: string) => {
    const next = new Set(selectedSet)
    if (next.has(slug)) {
      if (lockedSlugs.has(slug)) return
      next.delete(slug)
    } else next.add(slug)
    onChange([...next].sort())
  }

  const clear = () => {
    if (!lockedSlugs.size) onChange([])
    else onChange([...value].filter((s) => lockedSlugs.has(s)).sort((a, b) => a.localeCompare(b)))
  }

  return (
    <Field orientation="vertical" className={cn('gap-1.5', className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <FieldLabel htmlFor={`${id}-search`} className="text-foreground">
          {label}
        </FieldLabel>
        <div className="flex items-center gap-1.5">
          {value.length > 0 ? (
            <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={clear}>
              {t('clear', { count: value.length })}
            </Button>
          ) : null}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 px-2 text-xs"
            onClick={() => setOpen((o) => !o)}
          >
            {open ? t('hideList') : t('browse')}
          </Button>
        </div>
      </div>
      {open ? (
        <>
          <Input
            id={`${id}-search`}
            placeholder={searchPlaceholder}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="h-9"
          />
          <Card
            size="sm"
            className={cn(
              'max-h-48 gap-0 overflow-y-auto border-input px-2 py-2 text-sm',
              'space-y-1.5',
            )}
            role="listbox"
            aria-multiselectable
            aria-label={label}
          >
            {filtered.length === 0 ? (
              <p className="px-1 py-2 text-xs text-muted-foreground">{emptyHint}</p>
            ) : (
              filtered.map((row) => {
                const checked = selectedSet.has(row.slug)
                const rowId = `${id}-${row.slug}`
                const locked = lockedSlugs.has(row.slug)
                const populationPctForClass =
                  rarityPopulationMap != null
                    ? rarityPopulationMap[row.slug]
                    : rarityMap != null
                      ? (rarityMap[row.slug] ?? 0)
                      : undefined
                return (
                  <div
                    key={row.slug}
                    className={cn(
                      'flex items-start gap-2 rounded-sm px-1 py-0.5',
                      locked ? 'opacity-90' : 'cursor-pointer hover:bg-muted/60',
                    )}
                  >
                    <Checkbox
                      id={rowId}
                      className="mt-1 shrink-0"
                      checked={checked}
                      disabled={locked && checked}
                      onCheckedChange={() => toggle(row.slug)}
                    />
                    <Label
                      htmlFor={rowId}
                      className={cn(
                        'min-w-0 leading-snug font-medium text-foreground',
                        locked && checked ? 'cursor-default' : 'cursor-pointer',
                        rarityMap != null &&
                          bazaarRarityTextClass(populationPctForClass),
                      )}
                    >
                      {row.name}
                    </Label>
                  </div>
                )
              })
            )}
          </Card>
          <p className="text-xs text-muted-foreground">
            {t('mustIncludeAll')}
          </p>
        </>
      ) : value.length > 0 ? (
        <p className="text-xs text-muted-foreground">
          {t('selectedHint', { count: value.length })}
        </p>
      ) : null}
    </Field>
  )
}
