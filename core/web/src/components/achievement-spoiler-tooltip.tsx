'use client'

import { Fragment } from 'react'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { parseWikiSpoilerSegments, tibiaFandomWikiArticleUrl } from '@/lib/wikiPlainText'

type AchievementSpoilerTooltipProps = {
  spoiler: string | null | undefined
  children: React.ReactNode
  /** Extra classes on the hover target when a spoiler exists. */
  triggerClassName?: string
}

function WikiBoldFragments({ text }: { text: string }) {
  const parts = text.split("'''")
  if (parts.length === 1) return <>{text}</>
  return (
    <>
      {parts.map((part, j) =>
        j % 2 === 1 ? (
          <strong key={j} className="font-semibold text-foreground">
            {part}
          </strong>
        ) : (
          <Fragment key={j}>{part}</Fragment>
        ),
      )}
    </>
  )
}

function WikiSpoilerContent({ spoiler }: { spoiler: string }) {
  const segments = parseWikiSpoilerSegments(spoiler)
  return (
    <span className="inline whitespace-pre-line leading-snug">
      {segments.map((seg, i) =>
        seg.type === 'text' ? (
          <Fragment key={i}>
            <WikiBoldFragments text={seg.text} />
          </Fragment>
        ) : (
          <a
            key={i}
            href={tibiaFandomWikiArticleUrl(seg.page)}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-primary underline decoration-primary/60 underline-offset-2 hover:text-primary/90"
            onClick={(e) => e.stopPropagation()}
          >
            {seg.label}
          </a>
        ),
      )}
    </span>
  )
}

export function AchievementSpoilerTooltip({
  spoiler,
  children,
  triggerClassName,
}: AchievementSpoilerTooltipProps) {
  const raw = spoiler?.trim()
  if (!raw) return <>{children}</>

  return (
    <Tooltip delayDuration={400}>
      <TooltipTrigger asChild>
        <span
          className={cn(
            'inline cursor-help border-b border-dotted border-muted-foreground/50 underline-offset-2',
            triggerClassName,
          )}
        >
          {children}
        </span>
      </TooltipTrigger>
      <TooltipContent
        side="top"
        sideOffset={6}
        className={cn(
          'z-[1200] max-w-sm border border-border bg-popover px-3 py-2 text-xs leading-snug text-popover-foreground shadow-md',
          '[&>svg]:hidden',
        )}
      >
        <WikiSpoilerContent spoiler={raw} />
      </TooltipContent>
    </Tooltip>
  )
}
