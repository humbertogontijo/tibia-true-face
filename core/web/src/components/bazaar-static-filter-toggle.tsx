'use client'

import type { ReactNode } from 'react'
import { FieldLabel } from '@/components/ui/field'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { cn } from '@/lib/utils'

export type BazaarStaticFilterOption<T extends string = string> = {
  value: T
  label: ReactNode
  ariaLabel?: string
}

const toggleItemClass = cn(
  'min-w-0 flex-none gap-1.5 px-2.5 py-1.5 font-sans text-xs font-medium normal-case tracking-normal',
  'data-[state=on]:border-primary data-[state=on]:bg-primary/5',
)

type BazaarStaticFilterToggleGroupBase<T extends string> = {
  id?: string
  label?: ReactNode
  options: readonly BazaarStaticFilterOption<T>[]
  className?: string
  itemClassName?: string
  compact?: boolean
}

export function BazaarStaticFilterToggleGroup<T extends string>(
  props: BazaarStaticFilterToggleGroupBase<T> & {
    mode?: 'single'
    value: T | ''
    onValueChange: (value: T | '') => void
    anyOption?: BazaarStaticFilterOption<T> | { label: ReactNode; ariaLabel?: string }
  },
) {
  const {
    id,
    label,
    value,
    onValueChange,
    options,
    anyOption,
    className,
    itemClassName,
    compact = false,
    mode: _mode = 'single',
  } = props

  const toggleValue = value === '' ? '__any__' : value

  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      {label != null ? (
        <FieldLabel id={id ? `${id}-label` : undefined} className="leading-none">
          {label}
        </FieldLabel>
      ) : null}
      <ToggleGroup
        id={id}
        type="single"
        variant="outline"
        className={cn(
          'flex w-full flex-wrap justify-start gap-1.5',
          compact && 'gap-1',
        )}
        value={toggleValue}
        onValueChange={(v) => {
          if (!v || v === '__any__') onValueChange('')
          else onValueChange(v as T)
        }}
        aria-labelledby={id && label != null ? `${id}-label` : undefined}
      >
        {anyOption ? (
          <ToggleGroupItem
            value="__any__"
            aria-label={anyOption.ariaLabel}
            className={cn(toggleItemClass, itemClassName)}
          >
            {anyOption.label}
          </ToggleGroupItem>
        ) : null}
        {options.map((o) => (
          <ToggleGroupItem
            key={o.value}
            value={o.value}
            aria-label={o.ariaLabel}
            className={cn(toggleItemClass, itemClassName)}
          >
            {o.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  )
}

export function BazaarStaticFilterMultiToggleGroup<T extends string>(
  props: BazaarStaticFilterToggleGroupBase<T> & {
    value: readonly T[]
    onValueChange: (value: T[]) => void
  },
) {
  const {
    id,
    label,
    value,
    onValueChange,
    options,
    className,
    itemClassName,
    compact = false,
  } = props

  const allowed = new Set(options.map((o) => o.value))
  const toggleValue = value.filter((v) => allowed.has(v))

  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      {label != null ? (
        <FieldLabel id={id ? `${id}-label` : undefined} className="leading-none">
          {label}
        </FieldLabel>
      ) : null}
      <ToggleGroup
        id={id}
        type="multiple"
        variant="outline"
        className={cn(
          'flex w-full flex-wrap justify-start gap-1.5',
          compact && 'gap-1',
        )}
        value={[...toggleValue]}
        onValueChange={(next) => {
          const sorted = options
            .map((o) => o.value)
            .filter((v) => next.includes(v))
          onValueChange(sorted)
        }}
        aria-labelledby={id && label != null ? `${id}-label` : undefined}
      >
        {options.map((o) => (
          <ToggleGroupItem
            key={o.value}
            value={o.value}
            aria-label={o.ariaLabel}
            className={cn(toggleItemClass, itemClassName)}
          >
            {o.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  )
}
