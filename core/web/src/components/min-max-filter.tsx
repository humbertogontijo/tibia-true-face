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
   * `row` — min and max side by side (wraps when narrow).
   * `column` — min above max (same column width).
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
  const basis = cn('min-w-0 space-y-1.5', fieldBasis)
  return (
    <div
      className={cn(
        'flex w-full min-w-0 gap-3',
        pairLayout === 'column' ? 'flex-col' : 'flex-col sm:flex-row sm:flex-wrap',
        className,
      )}
    >
      <div className={basis}>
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
      <div className={basis}>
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
