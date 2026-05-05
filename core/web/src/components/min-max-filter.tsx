'use client'

import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

export type MinMaxFilterProps = {
  idPrefix: string
  minLabel: string
  maxLabel: string
  minValue: string
  maxValue: string
  onMinChange: (value: string) => void
  onMaxChange: (value: string) => void
  anyPlaceholder: string
  className?: string
  disabled?: boolean
  fieldBasis?: string
  /**
   * `row` — min and max in one horizontal row (`grid`: two columns even on narrow screens).
   * `column` — min stacked above max.
   */
  pairLayout?: 'row' | 'column'
}

/**
 * Paired numeric min / max inputs for bazaar-style filters (shared layout + spacing).
 */
export function MinMaxFilter({
  idPrefix,
  minLabel,
  maxLabel,
  minValue,
  maxValue,
  onMinChange,
  onMaxChange,
  anyPlaceholder,
  className,
  disabled,
  fieldBasis = 'flex-[1_1_9rem]',
  pairLayout = 'row',
}: MinMaxFilterProps) {
  const columnField = cn('min-w-0 space-y-1.5', fieldBasis)

  return (
    <div
      className={cn(
        'w-full min-w-0',
        pairLayout === 'column'
          ? cn('flex flex-col gap-3', className)
          : cn('grid grid-cols-2 gap-x-3 gap-y-2 sm:gap-x-4', className),
      )}
    >
      <div
        className={pairLayout === 'column' ? columnField : 'min-w-0 space-y-1'}
      >
        <Label htmlFor={`${idPrefix}-min`}>{minLabel}</Label>
        <Input
          id={`${idPrefix}-min`}
          inputMode="numeric"
          placeholder={anyPlaceholder}
          value={minValue}
          disabled={disabled}
          onChange={(e) => onMinChange(e.target.value)}
        />
      </div>
      <div
        className={pairLayout === 'column' ? columnField : 'min-w-0 space-y-1'}
      >
        <Label htmlFor={`${idPrefix}-max`}>{maxLabel}</Label>
        <Input
          id={`${idPrefix}-max`}
          inputMode="numeric"
          placeholder={anyPlaceholder}
          value={maxValue}
          disabled={disabled}
          onChange={(e) => onMaxChange(e.target.value)}
        />
      </div>
    </div>
  )
}
