'use client'

import { cn } from '@/lib/utils'

function skillLabel(key: string): string {
  if (key.length <= 1) return key.toUpperCase()
  return key.slice(0, 1).toUpperCase() + key.slice(1)
}

/** Progress within the current skill level: fractional part as 0–100% (Tibia / exevo-pan style). */
function skillLevelProgressPercent(value: number): number {
  return Math.round((value % 1) * 100)
}

function skillLevelInteger(value: number): number {
  return Math.floor(value)
}

export type CharacterSkillBarsProps = {
  skills: Record<string, number> | null | undefined
  className?: string
  /** Bazaar cards use tighter gaps; profile uses slightly roomier spacing. */
  density?: 'compact' | 'comfortable'
}

/**
 * Two-column skill grid; each bar fill is the fractional part of the skill (progress to next level).
 * Typical CharacterSkills + SkillBar layout for bazaar-style cards.
 */
export function CharacterSkillBars({
  skills,
  className,
  density = 'comfortable',
}: CharacterSkillBarsProps) {
  const entries = skills
    ? Object.entries(skills).sort(([a], [b]) => a.localeCompare(b))
    : []
  let highlightKey = entries[0]?.[0] ?? ''
  let maxSkill = 0
  for (const [k, v] of entries) {
    if (v > maxSkill) {
      maxSkill = v
      highlightKey = k
    }
  }

  if (entries.length === 0) return null

  const gap =
    density === 'compact'
      ? 'gap-x-1.5 gap-y-0.5 sm:gap-x-2 sm:gap-y-1 md:gap-x-3 md:gap-y-1.5'
      : 'gap-x-4 gap-y-2'
  /** Bazaar cards: keep three columns from `sm` up so the block stays short vs. auction meta. */
  const cols =
    density === 'compact' ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2'

  return (
    <div className={cn('grid', cols, gap, className)}>
      {entries.map(([key, value]) => {
        const pct = skillLevelProgressPercent(value)
        const level = skillLevelInteger(value)
        const isHi = key === highlightKey
        return (
          <div
            key={key}
            className={cn('min-w-0', density === 'compact' ? 'space-y-0 sm:space-y-0.5' : 'space-y-0.5')}
          >
            <div className="flex items-baseline justify-between gap-0.5 sm:gap-1">
              <span
                className={cn(
                  'truncate text-muted-foreground',
                  density === 'compact' ? 'text-[0.625rem] sm:text-xs' : 'text-xs',
                  isHi && 'font-medium text-emerald-900 dark:text-emerald-300',
                )}
              >
                {skillLabel(key)}
              </span>
              <span
                className={cn(
                  'shrink-0 font-mono tabular-nums',
                  density === 'compact' ? 'text-[0.625rem] sm:text-xs' : 'text-xs',
                  isHi
                    ? 'font-semibold text-emerald-900 dark:text-emerald-300'
                    : 'text-blue-900/80 dark:text-blue-300/90',
                )}
              >
                {level}
              </span>
            </div>
            <div
              className={cn(
                'overflow-hidden rounded-sm border border-border/60 bg-muted/50',
                density === 'compact' ? 'h-1 max-sm:h-0.5 sm:h-1.5' : 'h-1.5',
              )}
              title={`${skillLabel(key)} ${level} (${pct}%)`}
            >
              <div
                className={cn(
                  'h-full rounded-sm transition-[width] duration-300',
                  isHi
                    ? 'bg-emerald-500/90 shadow-[0_0_0_1px_rgba(16,185,129,0.35)] dark:bg-emerald-500/75'
                    : 'bg-blue-500/45 dark:bg-blue-500/40',
                )}
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        )
      })}
    </div>
  )
}
