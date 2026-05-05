'use client'

import type { ReactNode } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { formatCharacterStatNum } from '@/components/character-stat-displays-format'
import {
  AUCTION_META_CARD_SHELL,
  CHARACTER_CARD_STAT_SHELL,
  type AuctionStatTone,
} from '@/lib/auctionStatTone'
import { cn } from '@/lib/utils'

export type StatPixCardShell = 'character' | 'auction'

export type StatPixCardLeading =
  | { type: 'none' }
  | { type: 'image'; src: string }
  | { type: 'text'; text: string }

export type StatPixCardProps = {
  shell?: StatPixCardShell
  tone?: AuctionStatTone
  className?: string
  /** Native tooltip on the outer card */
  title?: string
  /** Exposed as `aria-label` on the card */
  ariaLabel: string
  density?: 'default' | 'tight'
  leading: StatPixCardLeading
  value?: string | number | null
  children?: ReactNode
  valueWrap?: boolean
  valueId?: string
  valueSlotClassName?: string
  /** When `leading.type === 'none'` */
  valueOnlyAlign?: 'fill' | 'center'
}

const SHELL: Record<StatPixCardShell, Record<AuctionStatTone, string>> = {
  character: CHARACTER_CARD_STAT_SHELL,
  auction: AUCTION_META_CARD_SHELL,
}

/**
 * Pixel icon (or short text lead) + value in a tinted card — shared shell for character stats,
 * vocation/world rows, and bazaar auction meta.
 */
export function StatPixCard({
  shell = 'character',
  tone = 'neutral',
  className,
  title,
  ariaLabel,
  density = 'default',
  leading,
  value,
  children,
  valueWrap = false,
  valueId,
  valueSlotClassName,
  valueOnlyAlign = 'fill',
}: StatPixCardProps) {
  const stringValue =
    typeof value === 'number'
      ? formatCharacterStatNum(value)
      : value === null || value === undefined || value === ''
        ? '—'
        : String(value)

  const valueEl =
    children != null ? (
      <span
        id={valueId}
        className={cn(
          'flex min-h-0 min-w-0 flex-1 items-center',
          density === 'tight' && 'min-h-0',
          valueSlotClassName,
        )}
      >
        {children}
      </span>
    ) : (
      <span
        id={valueId}
        className={cn(
          'flex min-h-0 min-w-0 flex-1 items-center text-foreground',
          density === 'tight' && 'min-h-0',
        )}
      >
        <span
          className={cn(
            'min-w-0 w-full font-bold',
            valueWrap
              ? cn(
                  'wrap-anywhere text-center leading-snug',
                  density === 'tight'
                    ? 'text-[0.65rem] @min-[18rem]/point-stats:text-xs'
                    : 'text-xs @min-[18rem]/point-stats:text-sm @min-[24rem]/point-stats:text-base',
                )
              : cn(
                  'truncate tabular-nums leading-none text-center',
                  density === 'tight'
                    ? 'text-[0.65rem] @min-[18rem]/point-stats:text-xs'
                    : 'text-xs @min-[18rem]/point-stats:text-sm @min-[24rem]/point-stats:text-base',
                ),
            valueSlotClassName,
          )}
        >
          {stringValue}
        </span>
      </span>
    )

  const leadingTextEl =
    leading.type === 'text' ? (
      <span
        className={cn(
          'flex shrink-0 select-none items-center justify-center self-stretch text-center font-bold uppercase leading-tight tracking-tight text-muted-foreground',
          density === 'tight'
            ? 'w-5 px-px text-[0.5rem] @min-[18rem]/point-stats:w-6 @min-[18rem]/point-stats:text-[0.55rem]'
            : 'w-6 px-0.5 text-[0.55rem] @min-[18rem]/point-stats:w-7 @min-[18rem]/point-stats:text-[0.6rem]',
        )}
        aria-hidden
      >
        {leading.text}
      </span>
    ) : null

  const leadingImageEl =
    leading.type === 'image' ? (
      <span
        className={cn(
          'flex shrink-0 select-none items-center justify-center self-stretch',
          density === 'tight'
            ? 'w-5 px-px @min-[18rem]/point-stats:w-6'
            : 'w-6 px-0.5 @min-[18rem]/point-stats:w-7',
        )}
        aria-hidden
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- Tibia pixel asset */}
        <img
          src={leading.src}
          alt=""
          className={cn(
            'max-h-[min(100%,2.75rem)] w-auto max-w-full object-contain [image-rendering:pixelated]',
            density === 'tight'
              ? 'h-4 @min-[18rem]/point-stats:h-[1.125rem] @min-[24rem]/point-stats:h-5'
              : 'h-5 @min-[18rem]/point-stats:h-6 @min-[24rem]/point-stats:h-7 @min-[32rem]/point-stats:h-8',
          )}
          draggable={false}
        />
      </span>
    ) : null

  const hasSideLead = leading.type === 'image' || leading.type === 'text'

  const centeredValueOnly = leading.type === 'none' && valueOnlyAlign === 'center'

  const rowBody = centeredValueOnly ? (
    <span
      id={valueId}
      className={cn(
        'min-w-0 max-w-full font-bold text-foreground',
        valueWrap
          ? cn(
              'wrap-anywhere px-1 text-center leading-snug text-pretty',
              density === 'tight'
                ? 'text-[0.65rem] @min-[18rem]/point-stats:text-xs'
                : 'text-xs @min-[18rem]/point-stats:text-sm @min-[24rem]/point-stats:text-base',
            )
          : cn(
              'truncate px-1 text-center leading-none tabular-nums',
              density === 'tight'
                ? 'text-[0.65rem] @min-[18rem]/point-stats:text-xs'
                : 'text-xs @min-[18rem]/point-stats:text-sm @min-[24rem]/point-stats:text-base',
            ),
        valueSlotClassName,
      )}
    >
      {children != null ? children : stringValue}
    </span>
  ) : (
    <>
      {leadingImageEl}
      {leadingTextEl}
      {valueEl}
    </>
  )

  return (
    <Card
      title={title}
      aria-label={ariaLabel}
      className={cn(
        'h-full min-h-0 min-w-0 gap-0 py-0 shadow-none',
        shell === 'auction' && 'w-full',
        SHELL[shell][tone],
        className,
      )}
    >
      <CardContent
        className={cn(
          'flex min-h-0 min-w-0 font-sans',
          centeredValueOnly
            ? cn(
                'h-full min-h-0 w-full flex-1 items-center justify-center px-1.5 py-0.5 @min-[18rem]/point-stats:px-2 @min-[24rem]/point-stats:py-1',
                valueWrap ? 'py-1' : '',
              )
            : cn(
                'h-full min-h-0 w-full flex-1 flex-row items-center justify-start gap-1 py-0.5 @min-[18rem]/point-stats:gap-1.5 @min-[24rem]/point-stats:gap-2 @min-[24rem]/point-stats:py-1',
                hasSideLead
                  ? 'px-1 @min-[18rem]/point-stats:px-1.5 @min-[24rem]/point-stats:px-2'
                  : 'px-1.5 @min-[18rem]/point-stats:px-2',
                density === 'tight' && '@min-[24rem]/point-stats:gap-1.5',
              ),
        )}
      >
        {rowBody}
      </CardContent>
    </Card>
  )
}
