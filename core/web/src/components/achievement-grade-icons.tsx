'use client'

import { CHARACTER_CARD_STAT_GIFS } from '@/lib/characterCardStatGifs'

type AchievementGradeIconsProps = {
  grade: number | null | undefined
  className?: string
}

/** Renders `grade` stacked Tibia achievement tier icons (wiki grade 1–4). */
export function AchievementGradeIcons({ grade, className }: AchievementGradeIconsProps) {
  if (grade == null || !Number.isFinite(grade) || grade < 1) {
    return <span className="text-muted-foreground">—</span>
  }
  const count = Math.min(4, Math.max(1, Math.floor(grade)))
  return (
    <span className={className ?? 'inline-flex items-center gap-0.5'} aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        // eslint-disable-next-line @next/next/no-img-element -- Tibia pixel asset
        <img
          key={i}
          src={CHARACTER_CARD_STAT_GIFS.achievement}
          alt=""
          className="pixelated size-4 shrink-0 object-contain"
          draggable={false}
        />
      ))}
    </span>
  )
}
