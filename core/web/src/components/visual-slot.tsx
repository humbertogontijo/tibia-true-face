import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { Card } from './ui/card'

export type VisualSlotProps = {
  children?: ReactNode
  className?: string
}

/**
 * Bordered inset surface for pixel sprites (outfit preview, bazaar featured items, etc.).
 */
export function VisualSlot({ children, className }: VisualSlotProps) {
  return (
    <Card
      className={cn(
        'relative overflow-hidden bg-muted',
        className,
      )}
    >
      {children}
    </Card>
  )
}
