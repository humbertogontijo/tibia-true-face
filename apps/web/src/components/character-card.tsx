'use client'

import Image from 'next/image'
import {
  CHARACTER_CARD_COMPACT_LAYOUTS,
  characterCardCompactTemplateAreas,
  type CharacterCardCompactLayoutId,
} from '@/components/character-card-compact-layout-config'
import '@/components/character-card-compact-layout.css'
import {
  CharacterAchievementPointsDisplay,
  CharacterAnimusMasteriesDisplay,
  CharacterBossPointsDisplay,
  CharacterCharmPointsTotalDisplay,
  CharacterCompactStatTile,
  CharacterGemsDisplay,
  CharacterHuntingTaskPointsDisplay,
  CharacterWorldCompactTile,
  formatCharacterGemsLrgLabel,
} from '@/components/character-stat-displays'
import { TibiaOutfitPreview } from '@/components/tibia-outfit-preview'
import { Card, CardContent } from '@/components/ui/card'
import { VisualSlot } from '@/components/visual-slot'
import { Link } from '@/i18n/navigation'
import {
  outfitImageUrl,
  resolveCharacterOutfitPreview,
} from '@/lib/outfitLookTypes'
import { publicCharacterPath } from '@/lib/routes'
import { cn } from '@/lib/utils'
import type { CharacterOutfit } from '@tibiagram/shared'
import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'

/** Matches `pr-2` + `pb-2` on outfit VisualSlot so the canvas fits the padded box. */
const VISUAL_SLOT_OUTFIT_INSET_PX = 8

/**
 * Outfit preview box (px) — bazaar grid, profile overview, and {@link CharacterCard}
 * (matches {@link VisualSlot} on the character page).
 */
export const CHARACTER_CARD_OUTFIT_PREVIEW_PX = 128

function visualSlotOutfitCanvasPx(previewSize: number) {
  return Math.max(24, previewSize - VISUAL_SLOT_OUTFIT_INSET_PX)
}

/** Shared shape for account list and public profile header card */
export type CharacterCardModel = {
  id: string
  name: string
  world: string | null
  level: number | null
  vocation: string | null
  sex?: string | null
  achievementPoints: number | null
  bossPoints?: number | null
  huntingTaskPoints?: number | null
  charmPointsTotal?: number | null
  gemLesser?: number | null
  gemRegular?: number | null
  gemGreater?: number | null
  animusMasteries?: number | null
  /** Bazaar listing: show transfer badge next to world */
  transfer?: boolean | null
  outfit: CharacterOutfit | null
  /** Account-linked characters only; omitted on public profile */
  verifiedAt?: string | null
}

export type CharacterCardProps = {
  character: CharacterCardModel
  variant: 'account' | 'public' | 'bazaar'
  /** Meatball menu — anchored top-end on the compact card (when present). */
  menu?: React.ReactNode
  /** Bazaar: full-card action opens the profile modal (Link is not used). */
  onCardClick?: () => void
  className?: string
}

/** Bazaar list: static.tibia.com trade sprite only (no client colorization). */
export type CharacterCardOutfitPreviewMode = 'colorized' | 'staticTrade'

export type CharacterCardCompactLayoutProps = {
  character: CharacterCardModel
  /** Pixel size for {@link TibiaOutfitPreview} width/height (responsive, from parent). */
  previewSize: number
  /** Uses {@link CHARACTER_CARD_COMPACT_LAYOUTS.transpose} when true. */
  transpose?: boolean
  omitOuterPadding?: boolean
  /**
   * `staticTrade` uses {@link outfitImageUrl} (same box size as colorized preview).
   * Default `colorized` for account / profile cards.
   */
  outfitPreview?: CharacterCardOutfitPreviewMode
  /** Bazaar list: wrap name/world/vocation/gems instead of truncating narrow columns. */
  wrapLongLabels?: boolean
}

function CompactGridArea({
  area,
  className,
  children,
}: {
  area: string
  className?: string
  children: ReactNode
}) {
  return (
    <div className={cn('min-h-0 min-w-0 h-full', className)} style={{ gridArea: area }}>
      {children}
    </div>
  )
}

/** Compact character card body — layout driven by {@link CHARACTER_CARD_COMPACT_LAYOUTS}. */
export function CharacterCardCompactLayout({
  character,
  previewSize,
  transpose = false,
  omitOuterPadding = false,
  outfitPreview = 'colorized',
  wrapLongLabels = false,
}: CharacterCardCompactLayoutProps) {
  const tProfile = useTranslations('profile')
  const preview = resolveCharacterOutfitPreview(character.outfit)

  const layoutId: CharacterCardCompactLayoutId = transpose ? 'transpose' : 'default'
  const layout = CHARACTER_CARD_COMPACT_LAYOUTS[layoutId]
  const outfitCanvasPx = visualSlotOutfitCanvasPx(previewSize)

  const pointProps = {
    achievementPoints: character.achievementPoints,
    huntingTaskPoints: character.huntingTaskPoints,
    charmPointsTotal: character.charmPointsTotal,
    bossPoints: character.bossPoints,
    animusMasteries: character.animusMasteries,
  }

  const gemsLabel = formatCharacterGemsLrgLabel(
    character.gemLesser,
    character.gemRegular,
    character.gemGreater,
  )

  return (
    <div
      className={cn(
        '@container/point-stats min-w-0 gap-x-2 gap-y-0.5 sm:gap-y-1 md:gap-x-3 md:gap-y-1.5',
        omitOuterPadding ? 'p-0' : 'p-2 sm:p-2.5 md:p-3',
      )}
      style={{
        display: 'grid',
        gridTemplateAreas: characterCardCompactTemplateAreas(layout),
        gridTemplateColumns: layout.templateColumns,
        ...(layout.templateRows ? { gridTemplateRows: layout.templateRows } : {}),
      }}
    >
      <CompactGridArea
        area="outfit"
        className="flex min-h-0 min-w-0 items-center justify-center self-stretch"
      >
        <div className="cc-compact-outfitShell">
          <div
            className="mx-auto flex min-h-0 min-w-0 shrink-0 justify-center"
            style={{
              width: previewSize,
              height: previewSize,
              flexShrink: 0,
            }}
          >
            <VisualSlot className="box-border aspect-square h-full w-full pt-0 pl-0 pr-2 pb-2">
              {preview ? (
                outfitPreview === 'staticTrade' ? (
                  <Image
                    src={outfitImageUrl(preview.lookTypeId, preview.addons)}
                    width={outfitCanvasPx}
                    height={outfitCanvasPx}
                    alt={tProfile('outfitPreviewAlt', { name: character.name })}
                    className="h-full w-full object-contain object-bottom"
                    unoptimized
                  />
                ) : (
                  <TibiaOutfitPreview
                    lookTypeId={preview.lookTypeId}
                    addons={preview.addons}
                    colors={preview.colors}
                    mountId={character.outfit?.mountId ?? null}
                    width={outfitCanvasPx}
                    height={outfitCanvasPx}
                    alt={tProfile('outfitPreviewAlt', { name: character.name })}
                    className="h-full w-full object-contain object-bottom"
                  />
                )
              ) : (
                <span className="flex h-full items-center justify-center px-1 text-center text-xs text-muted-foreground">
                  {tProfile('noOutfit')}
                </span>
              )}
            </VisualSlot>
          </div>
        </div>
      </CompactGridArea>

      <CompactGridArea area="name">
        <CharacterCompactStatTile
          omitLeading
          tooltipLabel={tProfile('tableName')}
          tone="neutral"
          value={character.name}
          valueWrap={wrapLongLabels}
          className="h-full min-h-0 w-full min-w-0"
        />
      </CompactGridArea>
      <CompactGridArea area="world">
        <CharacterWorldCompactTile
          world={character.world}
          transfer={character.transfer}
          valueWrap={wrapLongLabels}
          className="h-full min-h-0 w-full min-w-0"
        />
      </CompactGridArea>

      <CompactGridArea area="level">
        <CharacterCompactStatTile
          leadingText={tProfile('compactLvl')}
          tooltipLabel={tProfile('level')}
          tone="blue"
          value={character.level}
          className="h-full min-h-0 w-full min-w-0"
        />
      </CompactGridArea>
      <CompactGridArea area="vocation">
        <CharacterCompactStatTile
          omitLeading
          tooltipLabel={tProfile('vocationShort')}
          tone="muted"
          value={character.vocation}
          valueWrap={wrapLongLabels}
          className="h-full min-h-0 w-full min-w-0"
        />
      </CompactGridArea>

      <CompactGridArea area="achievementPoints" className="flex min-h-0 flex-col">
        <CharacterAchievementPointsDisplay value={pointProps.achievementPoints} />
      </CompactGridArea>
      <CompactGridArea area="huntingTaskPoints" className="flex min-h-0 flex-col">
        <CharacterHuntingTaskPointsDisplay value={pointProps.huntingTaskPoints} />
      </CompactGridArea>
      <CompactGridArea area="charmPointsTotal" className="flex min-h-0 flex-col">
        <CharacterCharmPointsTotalDisplay value={pointProps.charmPointsTotal} />
      </CompactGridArea>
      <CompactGridArea area="animusMasteries" className="flex min-h-0 flex-col">
        <CharacterAnimusMasteriesDisplay value={pointProps.animusMasteries} />
      </CompactGridArea>
      <CompactGridArea area="gems" className="flex min-h-0 flex-col">
        <CharacterGemsDisplay value={gemsLabel} valueWrap={wrapLongLabels} />
      </CompactGridArea>
      <CompactGridArea area="bossPoints" className="flex min-h-0 flex-col">
        <CharacterBossPointsDisplay value={pointProps.bossPoints} className="min-h-0 flex-1" />
      </CompactGridArea>
    </div>
  )
}

type CharacterCardShellProps = {
  character: CharacterCardModel
  variant: CharacterCardProps['variant']
  menu?: ReactNode
  onCardClick?: () => void
  className?: string
  outfitPreview: CharacterCardOutfitPreviewMode
  wrapLongLabels?: boolean
}

function CharacterCardShell({
  character,
  variant,
  menu,
  onCardClick,
  className,
  outfitPreview,
  wrapLongLabels = false,
}: CharacterCardShellProps) {
  const tProfile = useTranslations('profile')
  const isAccount = variant === 'account'
  const isBazaar = variant === 'bazaar'

  const card = (
    <Card
      className={cn(
        'relative gap-0 py-0 transition-all sm:gap-0 sm:py-0',
        (isAccount || isBazaar) && 'hover:-translate-y-1 hover:brightness-105',
        isBazaar &&
          'rounded-none border-0 shadow-none ring-0 hover:translate-y-0 hover:brightness-100',
        isBazaar &&
          onCardClick &&
          'cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
        className,
      )}
      tabIndex={isBazaar && onCardClick ? 0 : undefined}
      aria-labelledby={
        isBazaar && onCardClick ? `character-card-title-${character.id}` : undefined
      }
      onClick={isBazaar && onCardClick ? () => onCardClick() : undefined}
      onKeyDown={
        isBazaar && onCardClick
          ? (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              onCardClick()
            }
          }
          : undefined
      }
    >
      {menu ? (
        <div
          data-character-card-menu
          className="pointer-events-auto absolute end-2 top-2 z-30"
          onClick={(e) => e.stopPropagation()}
        >
          {menu}
        </div>
      ) : null}
      <CardContent
        className={cn(
          'p-0',
          menu && 'p-2 sm:p-2.5 md:p-3',
        )}
      >
        <CharacterCardCompactLayout
          character={character}
          previewSize={CHARACTER_CARD_OUTFIT_PREVIEW_PX}
          transpose={false}
          omitOuterPadding={Boolean(menu)}
          outfitPreview={outfitPreview}
          wrapLongLabels={wrapLongLabels}
        />
      </CardContent>
    </Card>
  )

  if (isAccount) {
    return (
      <Link
        href={publicCharacterPath(character.id)}
        className="block rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        aria-label={tProfile('viewAccountCardA11y', { name: character.name })}
      >
        {card}
      </Link>
    )
  }

  return card
}

export function CharacterCard({
  character,
  variant,
  menu,
  onCardClick,
  className,
}: CharacterCardProps) {
  return (
    <CharacterCardShell
      character={character}
      variant={variant}
      menu={menu}
      onCardClick={onCardClick}
      className={className}
      outfitPreview="colorized"
    />
  )
}

/** Bazaar listing card: same layout and stats as {@link CharacterCard}, outfit via {@link outfitImageUrl} (no colorization). */
export type AuctionCardProps = Omit<CharacterCardProps, 'variant'>

export function AuctionCard({ character, menu, onCardClick, className }: AuctionCardProps) {
  return (
    <CharacterCardShell
      character={character}
      variant="bazaar"
      menu={menu}
      onCardClick={onCardClick}
      className={className}
      outfitPreview="staticTrade"
      wrapLongLabels
    />
  )
}
