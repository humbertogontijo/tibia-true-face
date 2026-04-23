import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export type VisualSlotProps = {
  children?: ReactNode
  className?: string
}

/**
 * Bordered inset surface for pixel sprites (outfit preview, bazaar featured items, etc.).
 */
export function VisualSlot({ children, className }: VisualSlotProps) {
  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-lg border border-border bg-muted shadow-inner',
        className,
      )}
    >
      {children}
    </div>
  )
}
