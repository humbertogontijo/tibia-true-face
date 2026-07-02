'use client'

import type { AchievementAvailability } from '@tibia-true-face/shared'
import { cn } from '@/lib/utils'

type AchievementAvailabilityLabelProps = {
  availability: AchievementAvailability
  unlockedLabel: string
  availableLabel: string
  blockedLabel: string
  seasonalLabel: string
  mwcInactiveLabel: string
  /** ISO date (YYYY-MM-DD) when seasonal window opens. */
  availableFrom?: string | null
  /** Observer/wiki MWC title for tooltip. */
  mwcTitle?: string | null
  questTimeRaw?: string | null
  className?: string
}

function tooltipFor(props: AchievementAvailabilityLabelProps): string {
  const { availability, availableFrom, mwcTitle, questTimeRaw } = props
  if (availability === 'seasonal') {
    const parts = [props.seasonalLabel]
    if (availableFrom) parts.push(availableFrom)
    if (questTimeRaw) parts.push(questTimeRaw)
    return parts.join(' · ')
  }
  if (availability === 'mwc_inactive') {
    return mwcTitle ? `${props.mwcInactiveLabel}: ${mwcTitle}` : props.mwcInactiveLabel
  }
  if (availability === 'mwc_unknown') {
    return props.mwcInactiveLabel
  }
  if (availability === 'unlocked') return props.unlockedLabel
  if (availability === 'blocked') return props.blockedLabel
  return props.availableLabel
}

export function AchievementAvailabilityLabel({
  availability,
  unlockedLabel,
  availableLabel,
  blockedLabel,
  seasonalLabel,
  mwcInactiveLabel,
  availableFrom,
  mwcTitle,
  questTimeRaw,
  className,
}: AchievementAvailabilityLabelProps) {
  const title = tooltipFor({
    availability,
    unlockedLabel,
    availableLabel,
    blockedLabel,
    seasonalLabel,
    mwcInactiveLabel,
    availableFrom,
    mwcTitle,
    questTimeRaw,
  })

  if (availability === 'unlocked') {
    return (
      <span className={cn('text-lg text-foreground', className)} title={title}>
        ✓
      </span>
    )
  }
  if (availability === 'blocked') {
    return (
      <span
        className={cn('text-sm font-medium text-muted-foreground/80', className)}
        title={title}
      >
        ⊘
      </span>
    )
  }
  if (availability === 'seasonal') {
    return (
      <span
        className={cn('text-sm font-medium text-amber-600/90 dark:text-amber-400/90', className)}
        title={title}
      >
        ⏳
      </span>
    )
  }
  if (availability === 'mwc_inactive') {
    return (
      <span
        className={cn('text-sm font-medium text-sky-600/90 dark:text-sky-400/90', className)}
        title={title}
      >
        ◌
      </span>
    )
  }
  if (availability === 'mwc_unknown') {
    return (
      <span
        className={cn('text-sm font-medium text-muted-foreground/70', className)}
        title={title}
      >
        ?
      </span>
    )
  }
  return (
    <span className={cn('text-sm text-muted-foreground', className)} title={title}>
      —
    </span>
  )
}

export function achievementAvailabilitySortRank(
  availability: AchievementAvailability,
): number {
  switch (availability) {
    case 'available':
      return 0
    case 'unlocked':
      return 1
    case 'seasonal':
      return 2
    case 'mwc_inactive':
      return 3
    case 'mwc_unknown':
      return 3
    case 'blocked':
      return 4
    default:
      return 5
  }
}

export function achievementAvailabilityFilterLabel(
  availability: AchievementAvailability,
  labels: {
    unlocked: string
    available: string
    blocked: string
    seasonal: string
    mwcInactive: string
  },
): string {
  switch (availability) {
    case 'unlocked':
      return labels.unlocked
    case 'available':
      return labels.available
    case 'blocked':
      return labels.blocked
    case 'seasonal':
      return labels.seasonal
    case 'mwc_inactive':
      return labels.mwcInactive
    default:
      return availability
  }
}
