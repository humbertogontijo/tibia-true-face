'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useDomainRarityMetricMap } from '@/components/domain-rarity-population-provider'
import { bazaarItemUpgradeClassTextClass, bazaarRarityTextClass } from '@/lib/bazaarRarityStyle'
import { cn } from '@/lib/utils'
import type { RarityCatalogMetric } from '@tibia-true-face/shared'

export type BazaarCatalogPickItem = { id: string; name: string }

export type BazaarCatalogRemoteSearch = {
  /** Debounced server search; `selectedIds` are always resolved for label display. */
  search: (
    q: string,
    selectedIds: readonly string[],
  ) => Promise<{
    items: readonly BazaarCatalogPickItem[]
    upgradeClassById?: Record<string, number | null>
  }>
  /** Hint when the list is closed and nothing is typed yet. */
  closedHint?: string
  /** Hint when search returned no rows. */
  typeToSearchHint?: string
}

export function BazaarCatalogMultiSelect(props: {
  id: string
  label: string
  /** Sorted unique catalog ids (controlled). */
  value: readonly string[]
  onChange: (next: string[]) => void
  items?: readonly BazaarCatalogPickItem[]
  /** Server-side search for large catalogs (e.g. wiki items). */
  remoteSearch?: BazaarCatalogRemoteSearch
  searchPlaceholder?: string
  emptyHint?: string
  className?: string
  /** When true, the searchable list starts open (e.g. character edit achievements). */
  defaultExpanded?: boolean
  /** When set, option labels are tinted by global `rarity_catalog` population %. */
  rarityMetric?: RarityCatalogMetric
  /** Precomputed population % by id (e.g. combined outfit male+female tint). Overrides `rarityMetric`. */
  rarityPopulationMap?: Record<string, number>
  /** Precomputed wiki `upgradeclass` by id — label tint uses upgrade tier instead of population %. */
  upgradeClassById?: Record<string, number | null>
  /** Catalog ids from bazaar snapshot — cannot be deselected in character edit. */
  lockedIds?: ReadonlySet<string>
}) {
  const {
    id,
    label,
    value,
    onChange,
    items = [],
    remoteSearch,
    searchPlaceholder = 'Search by name…',
    emptyHint = 'No matches. Try another search.',
    className,
    defaultExpanded = false,
    rarityMetric,
    rarityPopulationMap,
    upgradeClassById: upgradeClassByIdProp,
    lockedIds = new Set<string>(),
  } = props
  const metricMap = useDomainRarityMetricMap(
    rarityPopulationMap != null || upgradeClassByIdProp != null ? undefined : rarityMetric,
  )
  const rarityMap = rarityPopulationMap ?? metricMap
  const t = useTranslations('bazaarCatalog')
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(defaultExpanded)
  const [remoteItems, setRemoteItems] = useState<BazaarCatalogPickItem[]>([])
  const [remoteUpgradeClassById, setRemoteUpgradeClassById] = useState<
    Record<string, number | null>
  >({})
  const [remoteLoading, setRemoteLoading] = useState(false)

  const selectedSet = useMemo(() => new Set(value), [value])
  const upgradeClassById = remoteSearch ? remoteUpgradeClassById : upgradeClassByIdProp
  const useUpgradeClassTint = upgradeClassById != null

  useEffect(() => {
    if (!remoteSearch || !open) return
    let cancelled = false
    const handle = window.setTimeout(() => {
      setRemoteLoading(true)
      remoteSearch
        .search(q, value)
        .then((result) => {
          if (cancelled) return
          setRemoteItems([...result.items])
          if (result.upgradeClassById) {
            setRemoteUpgradeClassById(result.upgradeClassById)
          }
        })
        .catch(() => {
          if (!cancelled) setRemoteItems([])
        })
        .finally(() => {
          if (!cancelled) setRemoteLoading(false)
        })
    }, q.trim() ? 250 : 0)
    return () => {
      cancelled = true
      window.clearTimeout(handle)
    }
  }, [remoteSearch, open, q, value])

  const filtered = useMemo(() => {
    if (remoteSearch) return remoteItems
    const qq = q.trim().toLowerCase()
    if (!qq) return items
    return items.filter(
      (i) =>
        i.name.toLowerCase().includes(qq) ||
        i.id.toLowerCase().includes(qq),
    )
  }, [items, q, remoteSearch, remoteItems])

  const toggle = useCallback(
    (pickId: string) => {
      const next = new Set(selectedSet)
      if (next.has(pickId)) {
        if (lockedIds.has(pickId)) return
        next.delete(pickId)
      } else next.add(pickId)
      onChange([...next].sort())
    },
    [selectedSet, lockedIds, onChange],
  )

  const clear = useCallback(() => {
    if (!lockedIds.size) onChange([])
    else onChange([...value].filter((s) => lockedIds.has(s)).sort((a, b) => a.localeCompare(b)))
  }, [lockedIds, onChange, value])

  const listEmptyHint = remoteSearch
    ? q.trim()
      ? emptyHint
      : (remoteSearch.typeToSearchHint ?? t('typeToSearch'))
    : emptyHint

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
            aria-busy={remoteLoading || undefined}
          >
            {remoteLoading && filtered.length === 0 ? (
              <p className="px-1 py-2 text-xs text-muted-foreground">{t('searching')}</p>
            ) : filtered.length === 0 ? (
              <p className="px-1 py-2 text-xs text-muted-foreground">{listEmptyHint}</p>
            ) : (
              filtered.map((row) => {
                const checked = selectedSet.has(row.id)
                const rowDomId = `${id}-${row.id}`
                const locked = lockedIds.has(row.id)
                const populationPctForClass =
                  rarityPopulationMap != null
                    ? rarityPopulationMap[row.id]
                    : rarityMap != null
                      ? (rarityMap[row.id] ?? 0)
                      : undefined
                const upgradeClassForClass = upgradeClassById?.[row.id]
                const labelTintClass = useUpgradeClassTint
                  ? bazaarItemUpgradeClassTextClass(upgradeClassForClass ?? null)
                  : rarityMap != null
                    ? bazaarRarityTextClass(populationPctForClass)
                    : ''
                return (
                  <div
                    key={row.id}
                    className={cn(
                      'flex items-start gap-2 rounded-sm px-1 py-0.5',
                      locked ? 'opacity-90' : 'cursor-pointer hover:bg-muted/60',
                    )}
                  >
                    <Checkbox
                      id={rowDomId}
                      className="mt-1 shrink-0"
                      checked={checked}
                      disabled={locked && checked}
                      onCheckedChange={() => toggle(row.id)}
                    />
                    <Label
                      htmlFor={rowDomId}
                      className={cn(
                        'min-w-0 leading-snug font-medium text-foreground',
                        locked && checked ? 'cursor-default' : 'cursor-pointer',
                        labelTintClass,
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
      ) : remoteSearch?.closedHint ? (
        <p className="text-xs text-muted-foreground">{remoteSearch.closedHint}</p>
      ) : null}
    </Field>
  )
}
