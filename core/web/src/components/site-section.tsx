import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Card } from '@/components/ui/card'
import { FieldDescription } from '@/components/ui/field'
import { cn } from '@/lib/utils'

export type SiteSectionProps = {
  id?: string
  eyebrow?: string
  title: string
  description?: string
  icon?: LucideIcon
  children: ReactNode
  className?: string
  headerClassName?: string
  /** Denser header (e.g. profile dialog). */
  size?: 'default' | 'compact'
}

export function SiteSection({
  id,
  eyebrow,
  title,
  description,
  icon: Icon,
  children,
  className,
  headerClassName,
  size = 'default',
}: SiteSectionProps) {
  const compact = size === 'compact'
  return (
    <section id={id} className={cn('scroll-mt-24', className)}>
      <div
        className={cn(
          'flex flex-col gap-2 border-l-4 border-primary bg-muted/30 pl-2.5 sm:pl-3',
          compact ? 'mb-2 gap-1.5 sm:mb-3' : 'mb-3 sm:mb-4 sm:gap-3 md:mb-5 md:pl-4',
          headerClassName,
        )}
      >
        <div className={cn('flex min-w-0 flex-1', compact ? 'gap-2' : 'gap-3')}>
          {Icon ? (
            <Card
              size="sm"
              className={cn(
                'mt-0.5 flex shrink-0 items-center justify-center gap-0 py-0 text-primary',
                compact ? 'h-8 w-8 min-h-8 min-w-8' : 'h-10 w-10 min-h-10 min-w-10',
              )}
              aria-hidden
            >
              <Icon className={compact ? 'h-4 w-4' : 'h-5 w-5'} />
            </Card>
          ) : null}
          <div className={cn('min-w-0 flex-1', compact ? 'space-y-0.5' : 'space-y-1')}>
            {eyebrow ? (
              <p
                className={cn(
                  'font-bold uppercase tracking-[0.35em] text-accent',
                  compact ? 'text-[0.65rem]' : 'text-xs sm:text-sm',
                )}
              >
                {eyebrow}
              </p>
            ) : null}
            <h2
              className={cn(
                'font-sans font-bold leading-snug tracking-tight text-foreground',
                compact ? 'text-base sm:text-lg' : 'text-xl sm:text-2xl',
              )}
            >
              {title}
            </h2>
            {description ? (
              <FieldDescription
                className={cn(
                  'leading-relaxed',
                  compact ? 'max-w-3xl text-xs' : 'max-w-4xl text-base',
                )}
              >
                {description}
              </FieldDescription>
            ) : null}
          </div>
        </div>
      </div>
      {children}
    </section>
  )
}
