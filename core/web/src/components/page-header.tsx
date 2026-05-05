import type { ReactNode } from 'react'
import { Card } from '@/components/ui/card'
import { FieldDescription } from '@/components/ui/field'
import { cn } from '@/lib/utils'

type PageHeaderProps = {
  eyebrow?: string
  title: string
  description?: string
  className?: string
  children?: ReactNode
}

export function PageHeader({
  eyebrow,
  title,
  description,
  className,
  children,
}: PageHeaderProps) {
  return (
    <Card
      className={cn(
        'relative mb-6 gap-3 p-3 sm:mb-8 sm:gap-4 sm:p-4 md:mb-10 md:flex-row md:items-end md:justify-between md:p-5',
        className,
      )}
    >
      <div
        className="pointer-events-none absolute inset-0 fan-hero-glow opacity-80"
        aria-hidden
      />
      <div className="relative space-y-2">
        {eyebrow ? (
          <p className="pixel-hud inline-block font-sans">{eyebrow}</p>
        ) : null}
        <h1 className="font-sans text-2xl font-bold leading-snug tracking-tight text-primary sm:text-3xl md:text-4xl">
          {title}
        </h1>
        {description ? (
          <FieldDescription className="max-w-4xl text-base leading-relaxed md:text-lg">
            {description}
          </FieldDescription>
        ) : null}
      </div>
      {children ? <div className="relative shrink-0">{children}</div> : null}
    </Card>
  )
}
