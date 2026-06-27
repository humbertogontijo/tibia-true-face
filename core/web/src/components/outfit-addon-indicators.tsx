'use client'

import { useTranslations } from 'next-intl'
import {
  addonBoolsFromAddonLevel,
  type AddonLevel,
} from '@/lib/outfitLookTypes'
import { cn } from '@/lib/utils'

export type OutfitAddonIndicatorsProps = {
  addons: AddonLevel
  className?: string
}

function addonAriaLabel(
  first: boolean,
  second: boolean,
  t: (key: 'addon1' | 'addon2' | 'addonNone') => string,
): string {
  const parts: string[] = []
  if (first) parts.push(t('addon1'))
  if (second) parts.push(t('addon2'))
  return parts.length > 0 ? parts.join(', ') : t('addonNone')
}

/**
 * Two pip indicators (addon 1 · addon 2) below the outfit inside a slot.
 */
export function OutfitAddonIndicators({ addons, className }: OutfitAddonIndicatorsProps) {
  const t = useTranslations('outfitEditor')
  const { first, second } = addonBoolsFromAddonLevel(addons)

  return (
    <div
      className={cn(
        'flex shrink-0 gap-0.5 rounded-full p-1 shadow-sm',
        className,
      )}
      role="img"
      aria-label={addonAriaLabel(first, second, t)}
    >
      <span
        aria-hidden
        className={cn(
          'h-1 min-w-0 flex-1 rounded-full',
          first ? 'bg-foreground/90' : 'bg-muted-foreground/25',
        )}
      />
      <span
        aria-hidden
        className={cn(
          'h-1 min-w-0 flex-1 rounded-full',
          second ? 'bg-foreground/90' : 'bg-muted-foreground/25',
        )}
      />
    </div>
  )
}
