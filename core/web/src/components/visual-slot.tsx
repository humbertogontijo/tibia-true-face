import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export type VisualSlotProps = {
  children?: ReactNode
  className?: string
}

/**
 * Bordered inset surface for pixel sprites (outfit preview, bazaar featured items, etc.).
 * `--visual-slot` is mixed from `--card` toward white so slots read lighter than outer panels.
 */
export function VisualSlot({ children, className }: VisualSlotProps) {
  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-xl border border-border bg-visual-slot text-visual-slot-foreground',
        className,
      )}
    >
      {children}
    </div>
  )
}
