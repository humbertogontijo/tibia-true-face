import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export function BazaarFilterSection(props: {
  title: string
  hint?: string
  children: ReactNode
  /** Tighter padding for mobile-collapsed panel */
  density?: 'default' | 'compact'
}) {
  return (
    <section
      className={cn(
        'space-y-2 rounded-sm border-2 border-border/80 bg-muted/15 sm:space-y-3',
        props.density === 'compact'
          ? 'px-2.5 py-2.5 sm:px-4 sm:py-4'
          : 'px-3 py-3 sm:px-4 sm:py-4',
      )}
    >
      <header className="space-y-0.5">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {props.title}
        </h2>
        {props.hint ? (
          <p className="text-xs text-muted-foreground/90">{props.hint}</p>
        ) : null}
      </header>
      <div className="space-y-3">{props.children}</div>
    </section>
  )
}
