'use client'

import type { ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { StatPixCard, type StatPixCardLeading } from '@/components/stat-pix-card'
import type { AuctionStatTone } from '@/lib/auctionStatTone'
import { cn } from '@/lib/utils'
import { CHARACTER_CARD_STAT_GIFS } from '@/lib/characterCardStatGifs'
import {
  formatCharacterGemsLrgLabel,
  formatCharacterStatNum,
} from '@/components/character-stat-displays-format'
import { formatCharacterCompletenessPct } from '@tibia-true-face/shared'

export type CharacterPointStatKind =
  | 'achievement'
  | 'huntingTask'
  | 'charm'
  | 'gems'
  | 'boss'
  | 'animus'
  | 'battleye_green'
  | 'battleye_yellow'
  | 'world_neutral'

const POINT_META: Record<
  CharacterPointStatKind,
  { tone: AuctionStatTone; iconSrc: string }
> = {
  achievement: { tone: 'amber', iconSrc: CHARACTER_CARD_STAT_GIFS.achievement },
  huntingTask: { tone: 'blue', iconSrc: CHARACTER_CARD_STAT_GIFS.huntingTask },
  charm: { tone: 'green', iconSrc: CHARACTER_CARD_STAT_GIFS.charm },
  gems: { tone: 'blue', iconSrc: CHARACTER_CARD_STAT_GIFS.gems },
  boss: { tone: 'blue', iconSrc: CHARACTER_CARD_STAT_GIFS.boss },
  animus: { tone: 'muted', iconSrc: CHARACTER_CARD_STAT_GIFS.animus },
  battleye_green: { tone: 'neutral', iconSrc: CHARACTER_CARD_STAT_GIFS.battleye_green },
  battleye_yellow: { tone: 'neutral', iconSrc: CHARACTER_CARD_STAT_GIFS.battleye_yellow },
  world_neutral: { tone: 'neutral', iconSrc: CHARACTER_CARD_STAT_GIFS.level },
}

const TITLE_KEY = {
  achievement: 'achievementPoints',
  huntingTask: 'huntingTaskPoints',
  charm: 'charmPointsTotal',
  gems: 'gems',
  boss: 'bossPoints',
  animus: 'animusMasteries',
  battleye_green: 'world',
  battleye_yellow: 'world',
  world_neutral: 'world',
} as const satisfies Record<CharacterPointStatKind, string>

export type CharacterCompactStatTileProps = {
  /** Tibia pixel icon; omit when using `leadingText` or `omitLeading`. */
  iconSrc?: string
  /** Short translated label in the icon column (e.g. `profile.compactLvl`). */
  leadingText?: string
  /** Value only — no icon or leading label (e.g. name). */
  omitLeading?: boolean
  tooltipLabel: string
  /** Full `aria-label` when the default (label + value) is insufficient */
  ariaLabel?: string
  /** Tile border / wash (point stats set automatically via {@link CharacterPointStatDisplay}). */
  tone?: AuctionStatTone
  /** Plain text / number (tabular when numeric). Ignored if `children` is set. */
  value?: string | number | null
  /** Rich value (e.g. world + transfer). */
  children?: ReactNode
  className?: string
  /** Identity row (name/world): smaller icon + type so rows align with point stats without dominating. */
  density?: 'default' | 'tight'
  /** Optional id for the value (e.g. card title `aria-labelledby`). */
  valueId?: string
  /** Extra classes on the value slot (e.g. `text-left` for long names). */
  valueSlotClassName?: string
  /** When set, long text wraps instead of truncating (e.g. bazaar grid cards). */
  valueWrap?: boolean
}

function resolvePixLeading(
  props: Pick<
    CharacterCompactStatTileProps,
    'iconSrc' | 'leadingText' | 'omitLeading'
  >,
): StatPixCardLeading {
  if (props.omitLeading) return { type: 'none' }
  if (props.leadingText != null && props.leadingText !== '')
    return { type: 'text', text: props.leadingText }
  if (props.iconSrc != null && props.iconSrc !== '')
    return { type: 'image', src: props.iconSrc }
  return { type: 'none' }
}

/**
 * Compact stat shell: optional pixel icon, optional short text label, or value-only — same tiles as points.
 * Outfit preview stays separate (real sprite, not this tile).
 */
export function CharacterCompactStatTile({
  iconSrc,
  leadingText,
  omitLeading,
  tooltipLabel,
  tone = 'neutral',
  value,
  children,
  className,
  density = 'default',
  valueId,
  valueSlotClassName,
  valueWrap = false,
  ariaLabel: ariaLabelProp,
}: CharacterCompactStatTileProps) {
  const leading = resolvePixLeading({ iconSrc, leadingText, omitLeading })

  const stringValue =
    typeof value === 'number'
      ? formatCharacterStatNum(value)
      : value === null || value === undefined || value === ''
        ? '—'
        : String(value)
  const defaultAria =
    children != null ? tooltipLabel : `${tooltipLabel}: ${stringValue}`

  return (
    <StatPixCard
      shell="character"
      tone={tone}
      className={className}
      title={tooltipLabel}
      ariaLabel={ariaLabelProp ?? defaultAria}
      density={density}
      leading={leading}
      value={value}
      valueWrap={valueWrap}
      valueId={valueId}
      valueSlotClassName={valueSlotClassName}
      valueOnlyAlign={omitLeading ? 'center' : 'fill'}
    >
      {children}
    </StatPixCard>
  )
}

type PointStatDisplayProps = {
  kind: CharacterPointStatKind
  value: string | number | null | undefined
  className?: string
  valueWrap?: boolean
  /** When set (e.g. from global point-stat snapshot), overrides the default per-kind color. */
  toneOverride?: AuctionStatTone
}

function CharacterPointStatDisplay({
  kind,
  value,
  className,
  valueWrap,
  toneOverride,
}: PointStatDisplayProps) {
  const t = useTranslations('profile')
  const meta = POINT_META[kind]
  const tone = toneOverride ?? meta.tone
  const tooltipLabel = t(TITLE_KEY[kind])
  const v =
    typeof value === 'number'
      ? value
      : value === null || value === undefined || value === ''
        ? null
        : value
  return (
    <CharacterCompactStatTile
      iconSrc={meta.iconSrc}
      tooltipLabel={tooltipLabel}
      tone={tone}
      value={v}
      className={className}
      valueWrap={valueWrap}
    />
  )
}

export function CharacterAchievementPointsDisplay(
  props: Omit<PointStatDisplayProps, 'kind'>,
) {
  return <CharacterPointStatDisplay kind="achievement" {...props} />
}

export function CharacterHuntingTaskPointsDisplay(
  props: Omit<PointStatDisplayProps, 'kind'>,
) {
  return <CharacterPointStatDisplay kind="huntingTask" {...props} />
}

export function CharacterCharmPointsTotalDisplay(props: Omit<PointStatDisplayProps, 'kind'>) {
  return <CharacterPointStatDisplay kind="charm" {...props} />
}

export function CharacterBossPointsDisplay(props: Omit<PointStatDisplayProps, 'kind'>) {
  return <CharacterPointStatDisplay kind="boss" {...props} />
}

export function CharacterAnimusMasteriesDisplay(props: Omit<PointStatDisplayProps, 'kind'>) {
  return <CharacterPointStatDisplay kind="animus" {...props} />
}

export function CharacterGemsDisplay(props: Omit<PointStatDisplayProps, 'kind'>) {
  return <CharacterPointStatDisplay kind="gems" {...props} />
}

export function CharacterCompletenessDisplay({
  completeness,
  className,
}: {
  completeness: number | null | undefined
  className?: string
}) {
  const t = useTranslations('profile')
  const pct = formatCharacterCompletenessPct(completeness ?? null)
  return (
    <CharacterCompactStatTile
      leadingText={t('completenessShort')}
      tooltipLabel={t('completenessHelp')}
      ariaLabel={`${t('completeness')}: ${pct ?? '—'}`}
      tone="neutral"
      value={pct}
      className={className}
    />
  )
}

export function CharacterWorldDisplay(
  props: Omit<PointStatDisplayProps, 'kind'> & {
    battleyeDate: string | null | undefined
  },
) {
  const { battleyeDate, ...rest } = props
  const kind =
    battleyeDate === 'release'
      ? 'battleye_green'
      : battleyeDate != null && battleyeDate !== ''
        ? 'battleye_yellow'
        : 'world_neutral'
  return <CharacterPointStatDisplay kind={kind} {...rest} />
}

export type CharacterPointStatsCompactGridProps = {
  achievementPoints: number | null | undefined
  huntingTaskPoints: number | null | undefined
  charmPointsTotal: number | null | undefined
  gemLesser?: number | null
  gemRegular?: number | null
  gemGreater?: number | null
  bossPoints: number | null | undefined
  animusMasteries: number | null | undefined
  className?: string
  bossClassName?: string
}

/** World row in compact character card — BattleEye GIF as tile icon; transfer badge styling from world transfer open. */
export function CharacterWorldCompactTile({
  world,
  battleyeDate,
  transfer,
  showTransferIndicator = true,
  valueWrap = false,
  className,
}: {
  world: string | null
  battleyeDate: string | null | undefined
  transfer: boolean | null | undefined
  showTransferIndicator?: boolean
  valueWrap?: boolean
  className?: string
}) {
  const t = useTranslations('profile')
  const tr = transfer === true
  const beKnown = battleyeDate != null && battleyeDate !== ''
  const showBattleEyeIcon = showTransferIndicator && beKnown
  const iconSrc = showBattleEyeIcon
    ? battleyeDate === 'release'
      ? CHARACTER_CARD_STAT_GIFS.battleye_green
      : CHARACTER_CARD_STAT_GIFS.battleye_yellow
    : CHARACTER_CARD_STAT_GIFS.level

  const transferKnown = transfer === true || transfer === false

  return (
    <CharacterCompactStatTile
      iconSrc={iconSrc}
      tooltipLabel={t('world')}
      ariaLabel={`${t('world')}: ${world ?? '—'}`}
      tone="neutral"
      valueWrap={valueWrap}
      className={className}
    >
      <span
        className={cn(
          'min-w-0 w-full font-bold',
          valueWrap
            ? 'block wrap-anywhere text-center leading-snug text-pretty text-xs @min-[18rem]/point-stats:text-sm @min-[24rem]/point-stats:text-base'
            : 'block truncate text-center leading-none text-xs @min-[18rem]/point-stats:text-sm @min-[24rem]/point-stats:text-base',
          'text-foreground',
        )}
        title={
          transferKnown
            ? tr
              ? t('transferTitleYes')
              : t('transferTitleNo')
            : undefined
        }
      >
        {world ?? '—'}
      </span>
    </CharacterCompactStatTile>
  )
}

/** Shared bazaar-style grid: four tiles, then gems (full width), then boss points below (full width). */
export function CharacterPointStatsCompactGrid({
  achievementPoints,
  huntingTaskPoints,
  charmPointsTotal,
  gemLesser,
  gemRegular,
  gemGreater,
  bossPoints,
  animusMasteries,
  className,
}: CharacterPointStatsCompactGridProps) {
  const gemsLabel = formatCharacterGemsLrgLabel(gemLesser, gemRegular, gemGreater)
  return (
    <div className={cn('@container/point-stats min-w-0', className)}>
      <div className="grid min-h-0 min-w-0 grid-cols-2 items-stretch gap-1 @min-[28rem]/point-stats:grid-cols-4 sm:gap-x-2 sm:gap-y-1.5">
        <CharacterAchievementPointsDisplay value={achievementPoints} />
        <CharacterHuntingTaskPointsDisplay value={huntingTaskPoints} />
        <CharacterCharmPointsTotalDisplay value={charmPointsTotal} />
        <CharacterAnimusMasteriesDisplay value={animusMasteries} />
        <CharacterGemsDisplay value={gemsLabel} />
        <CharacterBossPointsDisplay value={bossPoints} />
      </div>
    </div>
  )
}
