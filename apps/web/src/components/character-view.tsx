'use client'

import Image from 'next/image'
import { useMemo, type ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import {
  BookOpen,
  ChevronDown,
  Gem,
  Package,
  ScrollText,
  Sparkles,
  Swords,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { AchievementSpoilerTooltip } from '@/components/achievement-spoiler-tooltip'
import { TibiaOutfitPreview } from '@/components/tibia-outfit-preview'
import { useMergedPopulationPctGetter } from '@/components/domain-rarity-population-provider'
import { useTibiaWikiCatalog } from '@/components/tibia-wiki-catalog-provider'
import { enrichAchievementRowsFromCatalog } from '@/lib/enrichAchievementRows'
import { bazaarRarityTableRowClass, bazaarRarityTextClass } from '@/lib/bazaarRarityStyle'
import { cn } from '@/lib/utils'
import type {
  AchievementSlugSourceRow,
  CharacterAchievementRow,
  PublicCharacter,
} from '@/lib/characterProfileTypes'
import {
  BESTIARY_STEP_ORDER,
  BOSSTIARY_STEP_ORDER,
  bestiaryCountsByStep,
  bosstiaryCountsByStep,
  type BestiaryProgress,
  type BosstiaryProgress,
} from '@tibiagram/shared'
import {
  outfitImageUrl,
  resolveCharacterOutfitPreview,
} from '@/lib/outfitLookTypes'
import {
  CharacterBazaarSnapshotSection,
  CharacterListingServicesContent,
  CharacterListingStoreExtrasContent,
  hasCharacterListingExtras,
} from '@/components/character-bazaar-snapshot'
import { SiteSection } from '@/components/site-section'
import { CharacterSkillBars } from '@/components/character-skill-bars'
import {
  CHARACTER_CARD_OUTFIT_PREVIEW_PX,
  CharacterCardCompactLayout,
  type CharacterCardModel,
  type CharacterCardOutfitPreviewMode,
} from '@/components/character-card'
function skillLabel(key: string): string {
  if (key.length <= 1) return key.toUpperCase()
  return key.slice(0, 1).toUpperCase() + key.slice(1)
}

function sortedBestiaryEntries(p: BestiaryProgress) {
  return [...p.entries].sort(
    (a, b) => a.step - b.step || a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }),
  )
}

function sortedBosstiaryEntries(p: BosstiaryProgress) {
  return [...p.entries].sort(
    (a, b) => a.step - b.step || a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }),
  )
}

function BestiaryBosstiaryCompactSummary({
  bestiary,
  bosstiary,
}: {
  bestiary: BestiaryProgress | null
  bosstiary: BosstiaryProgress | null
}) {
  const t = useTranslations('profile')
  const lines: ReactNode[] = []
  if (bestiary?.entries.length) {
    const c = bestiaryCountsByStep(bestiary)
    lines.push(
      <p key="b" className="text-xs text-muted-foreground">
        <span className="font-medium text-foreground">{t('bestiary')}</span> {bestiary.entries.length}{' '}
        {t('creatures')} ·{' '}
        {BESTIARY_STEP_ORDER.map((s) => t('compactStep', { step: s, count: c[s] })).join(' · ')}
      </p>,
    )
  }
  if (bosstiary?.entries.length) {
    const c = bosstiaryCountsByStep(bosstiary)
    lines.push(
      <p key="bs" className="text-xs text-muted-foreground">
        <span className="font-medium text-foreground">{t('bosstiary')}</span> {bosstiary.entries.length}{' '}
        {t('bosses')} ·{' '}
        {BOSSTIARY_STEP_ORDER.map((s) => t('compactStep', { step: s, count: c[s] })).join(' · ')}
      </p>,
    )
  }
  return <div className="space-y-1">{lines}</div>
}

function StepCountPills({
  labels,
  counts,
}: {
  labels: string[]
  counts: number[]
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {labels.map((label, i) => (
        <div
          key={label}
          className="rounded-md border border-border/80 bg-muted/30 px-2.5 py-1.5 text-center"
        >
          <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {label}
          </div>
          <div className="font-mono text-sm font-semibold tabular-nums">{counts[i]}</div>
        </div>
      ))}
    </div>
  )
}

const sourceVariant: Record<
  CharacterAchievementRow['source'],
  'default' | 'secondary' | 'outline'
> = {
  auction: 'secondary',
  paste: 'default',
}

export function publicCharacterToCardModel(c: PublicCharacter): CharacterCardModel {
  return {
    id: c.id,
    name: c.name,
    world: c.world,
    level: c.level,
    vocation: c.vocation,
    sex: c.sex,
    achievementPoints: c.achievementPoints,
    bossPoints: c.bossPoints,
    huntingTaskPoints: c.huntingTaskPoints,
    charmPointsTotal: c.charmPointsTotal,
    gemLesser: c.gemLesser,
    gemRegular: c.gemRegular,
    gemGreater: c.gemGreater,
    animusMasteries: c.animusMasteries,
    transfer: c.transfer,
    outfit: c.outfit,
  }
}

export type CharacterViewProps = {
  character: PublicCharacter
  /** Slug + source; mapped to TibiaWiki display name, spoiler tooltip, etc. inside the view. */
  achievements: AchievementSlugSourceRow[]
  /** `full` = public page; `compact` = modal / preview (denser, less detail). */
  variant: 'full' | 'compact'
  /** When true, skips the Outfit card (e.g. overview already shows the outfit). */
  hideOutfitCard?: boolean
  /** `dialog` = bazaar profile modal: tighter sections and scroll regions. */
  layout?: 'page' | 'dialog'
  /** Meatball menu on the overview card (e.g. public character page). */
  overviewMenu?: ReactNode
  /**
   * Extra content directly under the overview compact card (e.g. {@link AuctionView} passes
   * auction ends / bid).
   */
  overviewAddon?: ReactNode
  /**
   * Bazaar auction UI uses `staticTrade` (GIF from Tibia) — no client colorization.
   * Default `colorized` for public character pages.
   */
  outfitPreview?: CharacterCardOutfitPreviewMode
  className?: string
}

/** Character data: outfit, skills, achievements, bestiary/bosstiary, listing extras — no auction UI. */
export function CharacterView({
  character,
  achievements,
  variant,
  hideOutfitCard = false,
  layout = 'page',
  overviewMenu,
  overviewAddon,
  outfitPreview = 'colorized',
  className,
}: CharacterViewProps) {
  const t = useTranslations('profile')
  const tc = useTranslations('common')
  const preview = resolveCharacterOutfitPreview(character.outfit)
  const catalog = useTibiaWikiCatalog()
  const mergePopulationPct = useMergedPopulationPctGetter()
  const achievementRows = useMemo(
    () => enrichAchievementRowsFromCatalog(achievements, catalog),
    [achievements, catalog],
  )
  const mountLabel = useMemo(() => {
    const id = character.outfit?.mountId?.trim()
    if (!id) return null
    const m = catalog?.mounts.find((x) => x.mount_id === id)
    return m?.name ?? t('mountFallback', { id })
  }, [catalog, character.outfit?.mountId, t])
  const skills = character.skills
  const skillEntries = skills
    ? Object.entries(skills).sort(([a], [b]) => a.localeCompare(b))
    : []

  const bySource = achievementRows.reduce(
    (acc, row) => {
      acc[row.source] = (acc[row.source] ?? 0) + 1
      return acc
    },
    {} as Record<string, number>,
  )

  const compact = variant === 'compact'
  const isDialog = layout === 'dialog'
  const sectionSize = isDialog ? 'compact' : 'default'

  const cardModel = publicCharacterToCardModel(character)

  if (compact) {
    return (
      <div className={cn('space-y-3', className)}>
        <Card className="overflow-hidden">
          <CardContent className="p-0">
            <CharacterCardCompactLayout
              character={cardModel}
              transpose
              previewSize={CHARACTER_CARD_OUTFIT_PREVIEW_PX}
              outfitPreview={outfitPreview}
            />
          </CardContent>
        </Card>
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap gap-1.5 text-xs text-muted-foreground">
            {achievementRows.length > 0 ? (
              <span>
                {achievementRows.length === 1
                  ? t('achievementCount', { count: achievementRows.length })
                  : t('achievementCountPlural', { count: achievementRows.length })}
              </span>
            ) : null}
          </div>
          {achievementRows.length > 0 ? (
            <p className="text-xs text-muted-foreground line-clamp-3">
              {achievementRows.slice(0, 8).map((row, i) => (
                <span key={`${row.slug}-${row.source}`}>
                  {i > 0 ? <span className="text-muted-foreground/70"> · </span> : null}
                  <AchievementSpoilerTooltip spoiler={row.spoiler} triggerClassName="text-foreground/90">
                    <span
                      className={cn(
                        bazaarRarityTextClass(
                          mergePopulationPct(
                            'achievement',
                            row.slug,
                            character.rarityPopulationPcts?.achievement?.[row.slug],
                          ),
                        ),
                      )}
                    >
                      {row.displayName}
                    </span>
                  </AchievementSpoilerTooltip>
                </span>
              ))}
              {achievementRows.length > 8 ? (
                <span className="text-muted-foreground/80">
                  {' '}
                  · +{achievementRows.length - 8}
                </span>
              ) : null}
            </p>
          ) : null}
          {skillEntries.length > 0 ? (
            <p className="text-xs text-muted-foreground line-clamp-2">
              {skillEntries
                .slice(0, 4)
                .map(([k, v]) => `${skillLabel(k)} ${v}`)
                .join(' · ')}
              {skillEntries.length > 4 ? '…' : ''}
            </p>
          ) : null}
        </div>
        {(character.bestiary?.entries.length || character.bosstiary?.entries.length) ? (
          <div className="space-y-1 border-t border-border/60 pt-2">
            <BestiaryBosstiaryCompactSummary
              bestiary={character.bestiary}
              bosstiary={character.bosstiary}
            />
          </div>
        ) : null}
        <CharacterBazaarSnapshotSection character={character} />
      </div>
    )
  }

  const hasHuntingLog =
    Boolean(character.bestiary?.entries.length) ||
    Boolean(character.bosstiary?.entries.length)

  return (
    <div
      className={cn(
        isDialog ? 'space-y-5 md:space-y-6' : 'space-y-10 md:space-y-12',
        className,
      )}
    >
      <div
        className={cn(
          'space-y-3 border border-border/70 shadow-sm',
          isDialog
            ? 'rounded-sm bg-muted/10 p-3 sm:p-3.5'
            : 'fan-surface p-4 sm:p-5',
        )}
      >
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {t('overview')}
        </p>
        <Card className="relative overflow-hidden border-border/80 shadow-sm">
          {overviewMenu ? (
            <div
              data-character-card-menu
              className="pointer-events-auto absolute end-2 top-2 z-30"
              onClick={(e) => e.stopPropagation()}
            >
              {overviewMenu}
            </div>
          ) : null}
          <CardContent className={cn('p-0', overviewMenu && 'p-2 sm:p-2.5 md:p-3')}>
            <CharacterCardCompactLayout
              character={cardModel}
              transpose
              previewSize={CHARACTER_CARD_OUTFIT_PREVIEW_PX}
              omitOuterPadding={Boolean(overviewMenu)}
              outfitPreview={outfitPreview}
            />
          </CardContent>
        </Card>
        {overviewAddon}
      </div>

      {!hideOutfitCard ? (
        <SiteSection
          size={sectionSize}
          icon={Sparkles}
          eyebrow={t('appearance')}
          title={t('outfit')}
          description={t('outfitDescription')}
        >
          <Card>
            <CardContent className="pt-6">
              <div className="flex flex-col gap-6 sm:flex-row sm:gap-10">
                <div className="flex shrink-0 flex-col items-center gap-2 sm:items-start">
                  <div
                    className="relative overflow-hidden rounded-sm border-2 border-border bg-muted shadow-pixel"
                    style={{
                      width: CHARACTER_CARD_OUTFIT_PREVIEW_PX,
                      height: CHARACTER_CARD_OUTFIT_PREVIEW_PX,
                    }}
                  >
                    {preview ? (
                      outfitPreview === 'staticTrade' ? (
                        <Image
                          src={outfitImageUrl(preview.lookTypeId, preview.addons)}
                          width={CHARACTER_CARD_OUTFIT_PREVIEW_PX}
                          height={CHARACTER_CARD_OUTFIT_PREVIEW_PX}
                          alt={`${character.name} outfit`}
                          className="object-contain object-bottom"
                          unoptimized
                        />
                      ) : (
                        <TibiaOutfitPreview
                          lookTypeId={preview.lookTypeId}
                          addons={preview.addons}
                          colors={preview.colors}
                          mountId={character.outfit?.mountId ?? null}
                          width={CHARACTER_CARD_OUTFIT_PREVIEW_PX}
                          height={CHARACTER_CARD_OUTFIT_PREVIEW_PX}
                          alt={`${character.name} outfit`}
                          className="object-contain object-bottom"
                        />
                      )
                    ) : (
                      <span className="flex h-full items-center justify-center px-2 text-center text-sm text-muted-foreground">
                        {t('noOutfit')}
                      </span>
                    )}
                  </div>
                </div>
                <dl className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2">
                  <div>
                    <dt className="text-xs font-medium text-muted-foreground">{t('sex')}</dt>
                    <dd className="text-sm">{character.sex ?? '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-muted-foreground">{t('outfitLookTypeId')}</dt>
                    <dd className="font-mono text-sm break-all">{character.outfit?.id ?? '—'}</dd>
                  </div>
                  {mountLabel ? (
                    <div>
                      <dt className="text-xs font-medium text-muted-foreground">{t('mount')}</dt>
                      <dd className="text-sm">{mountLabel}</dd>
                    </div>
                  ) : null}
                </dl>
              </div>
            </CardContent>
          </Card>
        </SiteSection>
      ) : null}

      {skillEntries.length > 0 ? (
        <SiteSection
          size={sectionSize}
          icon={Swords}
          eyebrow={t('combat')}
          title={t('skills')}
          description={t('skillsDescription')}
        >
          <div
            className={cn(
              'border border-border/80 shadow-md',
              isDialog
                ? 'rounded-sm bg-card/40 p-3 sm:p-3.5'
                : 'fan-surface p-4 sm:p-5',
            )}
          >
            <CharacterSkillBars skills={character.skills} density="comfortable" />
          </div>
        </SiteSection>
      ) : null}

      <SiteSection
        size={sectionSize}
        icon={ScrollText}
        eyebrow={t('records')}
        title={t('achievements')}
        description={
          achievementRows.length > 0
            ? t('achievementsDescriptionStored', {
                count: achievementRows.length,
                sources: Object.entries(bySource)
                  .map(([s, n]) => `${s}: ${n}`)
                  .join(' · '),
              })
            : t('achievementsDescriptionEmpty')
        }
      >
        <div
          className={cn(
            'overflow-hidden border border-border/80 shadow-md',
            isDialog ? 'rounded-sm bg-card/30' : 'fan-surface',
          )}
        >
          <details className="group" open={achievementRows.length > 0}>
            <summary
              className={cn(
                'flex cursor-pointer list-none items-start justify-between gap-3 [&::-webkit-details-marker]:hidden',
                isDialog ? 'px-3 py-2 sm:px-4' : 'px-4 py-3 sm:px-5',
              )}
            >
              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="text-sm font-medium text-foreground">
                  {achievementRows.length > 0 ? t('fullTable') : t('nothingYet')}
                </p>
                <p className="text-xs text-muted-foreground">
                  {achievementRows.length > 0
                    ? t('collapseHint')
                    : t('ownersHint')}
                </p>
              </div>
              <ChevronDown
                aria-hidden
                className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180"
              />
            </summary>
            {achievementRows.length > 0 ? (
              <div
                className={cn(
                  'border-t border-border/60 px-2 pb-3 pt-2 sm:px-4',
                  isDialog && 'pb-2',
                )}
              >
                <div
                  className={cn(
                    'w-full overflow-x-auto rounded-lg border border-border/80 bg-background/40',
                    isDialog && 'max-h-[min(38vh,22rem)] overflow-y-auto',
                  )}
                >
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t('tableName')}</TableHead>
                        <TableHead className="w-14">{t('tableGrade')}</TableHead>
                        <TableHead className="w-20">{t('tableSecret')}</TableHead>
                        <TableHead className="min-w-[12rem]">{t('tableDescription')}</TableHead>
                        <TableHead className="w-16">{t('tablePts')}</TableHead>
                        <TableHead className="w-28">{t('tableSource')}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {achievementRows.map((row) => (
                        <TableRow
                          key={`${row.slug}-${row.source}`}
                          className={bazaarRarityTableRowClass(
                            mergePopulationPct(
                              'achievement',
                              row.slug,
                              character.rarityPopulationPcts?.achievement?.[row.slug],
                            ),
                          )}
                        >
                          <TableCell className="font-medium">
                            <AchievementSpoilerTooltip spoiler={row.spoiler}>
                              <span>{row.displayName}</span>
                            </AchievementSpoilerTooltip>
                          </TableCell>
                          <TableCell className="text-xs tabular-nums text-muted-foreground">
                            {row.grade ?? '—'}
                          </TableCell>
                          <TableCell>
                            {row.secret ? (
                              <Badge variant="outline" className="text-xs">
                                {t('secretBadge')}
                              </Badge>
                            ) : (
                              <span className="text-xs text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell
                            className="max-w-md text-xs text-muted-foreground"
                            title={row.description ?? undefined}
                          >
                            {row.description ? (
                              <span className="line-clamp-2">{row.description}</span>
                            ) : (
                              '—'
                            )}
                          </TableCell>
                          <TableCell className="font-mono text-xs tabular-nums">
                            {row.points ?? '—'}
                          </TableCell>
                          <TableCell>
                            <Badge variant={sourceVariant[row.source]} className="text-xs capitalize">
                              {row.source}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>
            ) : (
              <div className="border-t border-border/60 px-4 pb-4 pt-3 sm:px-5">
                <p className="text-sm text-muted-foreground">
                  {t('emptyAchievementsBody')}
                </p>
              </div>
            )}
          </details>
        </div>
      </SiteSection>

      {hasHuntingLog ? (
        <SiteSection
          size={sectionSize}
          icon={BookOpen}
          eyebrow={t('huntingLog')}
          title={t('creatureCompendium')}
          description={t('compendiumDescription')}
        >
          <div className={cn('grid lg:grid-cols-2', isDialog ? 'gap-4' : 'gap-6')}>
            {character.bestiary != null && character.bestiary.entries.length > 0 ? (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className={cn(isDialog && 'text-base')}>{t('bestiaryCardTitle')}</CardTitle>
                  <CardDescription>
                    {character.bestiary.entries.length === 1
                      ? t('bestiaryCardDescription', { count: character.bestiary.entries.length })
                      : t('bestiaryCardDescriptionPlural', { count: character.bestiary.entries.length })}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <StepCountPills
                    labels={BESTIARY_STEP_ORDER.map((s) => t('stepLabel', { step: s }))}
                    counts={BESTIARY_STEP_ORDER.map((s) =>
                      bestiaryCountsByStep(character.bestiary!)[s],
                    )}
                  />
                  <div
                    className={cn(
                      'w-full overflow-auto rounded-md border border-border/80',
                      isDialog ? 'max-h-[min(34vh,16rem)]' : 'max-h-96',
                    )}
                  >
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="w-16">{t('stepCol')}</TableHead>
                          <TableHead className="w-24">{t('kills')}</TableHead>
                          <TableHead>{t('nameCol')}</TableHead>
                          <TableHead className="w-24">{t('mastery')}</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {sortedBestiaryEntries(character.bestiary).map((row, i) => (
                          <TableRow
                            key={`${row.slug ?? row.name}-${row.step}-${i}`}
                            className={bazaarRarityTableRowClass(
                              mergePopulationPct(
                                'bestiary',
                                row.slug,
                                row.slug
                                  ? character.rarityPopulationPcts?.bestiary?.[row.slug]
                                  : undefined,
                              ),
                            )}
                          >
                            <TableCell className="tabular-nums text-muted-foreground">
                              {row.step}
                            </TableCell>
                            <TableCell className="font-mono text-xs tabular-nums">
                              {row.kills.toLocaleString()}
                            </TableCell>
                            <TableCell className="text-sm">{row.name}</TableCell>
                            <TableCell>
                              {row.masteryUnlocked ? (
                                <Badge variant="secondary" className="text-xs">
                                  {tc('yes')}
                                </Badge>
                              ) : (
                                <span className="text-xs text-muted-foreground">—</span>
                              )}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </CardContent>
              </Card>
            ) : null}
            {character.bosstiary != null && character.bosstiary.entries.length > 0 ? (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className={cn(isDialog && 'text-base')}>{t('bosstiaryCardTitle')}</CardTitle>
                  <CardDescription>
                    {character.bosstiary.entries.length === 1
                      ? t('bosstiaryCardDescription', { count: character.bosstiary.entries.length })
                      : t('bosstiaryCardDescriptionPlural', { count: character.bosstiary.entries.length })}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <StepCountPills
                    labels={BOSSTIARY_STEP_ORDER.map((s) => t('stepLabel', { step: s }))}
                    counts={BOSSTIARY_STEP_ORDER.map((s) =>
                      bosstiaryCountsByStep(character.bosstiary!)[s],
                    )}
                  />
                  <div
                    className={cn(
                      'w-full overflow-auto rounded-md border border-border/80',
                      isDialog ? 'max-h-[min(34vh,16rem)]' : 'max-h-96',
                    )}
                  >
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="w-16">{t('stepCol')}</TableHead>
                          <TableHead className="w-24">{t('kills')}</TableHead>
                          <TableHead>{t('nameCol')}</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {sortedBosstiaryEntries(character.bosstiary).map((row, i) => (
                          <TableRow
                            key={`${row.slug ?? row.name}-${row.step}-${i}`}
                            className={bazaarRarityTableRowClass(
                              mergePopulationPct(
                                'bosstiary',
                                row.slug,
                                row.slug
                                  ? character.rarityPopulationPcts?.bosstiary?.[row.slug]
                                  : undefined,
                              ),
                            )}
                          >
                            <TableCell className="tabular-nums text-muted-foreground">
                              {row.step}
                            </TableCell>
                            <TableCell className="font-mono text-xs tabular-nums">
                              {row.kills.toLocaleString()}
                            </TableCell>
                            <TableCell className="text-sm">{row.name}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </CardContent>
              </Card>
            ) : null}
          </div>
        </SiteSection>
      ) : null}

      {hasCharacterListingExtras(character) ? (
        <>
          <SiteSection
            size={sectionSize}
            icon={Gem}
            eyebrow={t('account')}
            title={t('servicesTitle')}
            description={t('servicesDescription')}
          >
            <div
              className={cn(
                'border border-border/80 shadow-md',
                isDialog
                  ? 'rounded-sm bg-card/40 p-3 sm:p-4'
                  : 'fan-surface p-4 sm:p-6',
              )}
            >
              <CharacterListingServicesContent c={character} />
            </div>
          </SiteSection>
          <SiteSection
            size={sectionSize}
            icon={Package}
            eyebrow={t('storeEyebrow')}
            title={t('storeTitle')}
            description={t('storeDescription')}
          >
            <div
              className={cn(
                'border border-border/80 shadow-md',
                isDialog
                  ? 'rounded-sm bg-card/40 p-3 sm:p-4'
                  : 'fan-surface p-4 sm:p-6',
              )}
            >
              <CharacterListingStoreExtrasContent c={character} />
            </div>
          </SiteSection>
        </>
      ) : null}

    </div>
  )
}
