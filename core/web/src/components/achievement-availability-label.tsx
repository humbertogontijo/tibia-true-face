'use client'

import type { AchievementAvailability } from '@tibia-true-face/shared'
import { cn } from '@/lib/utils'

type AchievementAvailabilityLabelProps = {
  availability: AchievementAvailability
  unlockedLabel: string
  availableLabel: string
  blockedLabel: string
  className?: string
}

export function AchievementAvailabilityLabel({
  availability,
  unlockedLabel,
  availableLabel,
  blockedLabel,
  className,
}: AchievementAvailabilityLabelProps) {
  if (availability === 'unlocked') {
    return (
      <span className={cn('text-lg text-foreground', className)} title={unlockedLabel}>
        ✓
      </span>
    )
  }
  if (availability === 'blocked') {
    return (
      <span
        className={cn('text-sm font-medium text-muted-foreground/80', className)}
        title={blockedLabel}
      >
        ⊘
      </span>
    )
  }
  return (
    <span className={cn('text-sm text-muted-foreground', className)} title={availableLabel}>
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
    case 'blocked':
      return 2
    default:
      return 3
  }
}
