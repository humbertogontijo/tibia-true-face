'use client'

import Image from 'next/image'
import { useMemo, type ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import {
  BookOpen,
  ChevronDown,
  Flag,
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
import { useMergedPopulationPctGetter } from '@/components/domain-rarity-population-provider'
import { TibiaOutfitPreview } from '@/components/tibia-outfit-preview'
import { useTibiaWikiCatalog } from '@/components/tibia-wiki-catalog-provider'
import {
  bazaarRarityTableRowClass,
  bazaarRarityTextClass,
} from '@/lib/bazaarRarityStyle'
import { enrichAchievementRowsFromCatalog } from '@/lib/enrichAchievementRows'
import { compareOrdinal } from '@/lib/ordinalStringCompare'
import { cn } from '@/lib/utils'
import { publicCharacterToCardModel } from '@/lib/publicCharacterToCardModel'
import { bazaarOutfitListingPopulationPct } from '@/lib/bazaarOutfitListingRarity'
import type {
  AchievementIdSourceRow,
  CharacterAchievementRow,
  PublicCharacter,
} from '@/lib/characterProfileTypes'
import type { PublicWikiCatalog } from '@tibia-true-face/tibia-wiki'
import {
  BESTIARY_STEP_ORDER,
  BOSSTIARY_STEP_ORDER,
  BAZAAR_IMBUEMENT_TYPES_TOTAL,
  bestiaryCountsByStep,
  bosstiaryCountsByStep,
  type BestiaryProgress,
  type BosstiaryProgress,
  type RarityCatalogMetric,
} from '@tibia-true-face/shared'
import {
  outfitImageUrl,
  resolveCharacterOutfitPreview,
} from '@/lib/outfitLookTypes'
import {
  CharacterBazaarSnapshotSection,
  CharacterListingImbuementsTable,
  CharacterListingQuestsTable,
  CharacterListingServicesContent,
  CharacterListingStoreExtrasContent,
  hasCharacterListingExtras,
} from '@/components/character-bazaar-snapshot'
import { CharacterCompletenessDisplay } from '@/components/character-stat-displays'
import { SiteSection } from '@/components/site-section'
import { CharacterSkillBars } from '@/components/character-skill-bars'
import {
  CharacterCardCompactLayout,
} from '@/components/character-card'
import { CHARACTER_CARD_OUTFIT_PREVIEW_PX } from '@/components/character-card-constants'
import type { CharacterCardOutfitPreviewMode } from '@/components/character-card-types'
function skillLabel(key: string): string {
  if (key.length <= 1) return key.toUpperCase()
  return key.slice(0, 1).toUpperCase() + key.slice(1)
}

function bestiaryDisplayName(catalog: PublicWikiCatalog | null, slug: string | undefined): string {
  const s = slug?.trim()
  if (!s) return '—'
  return catalog?.bestiary.find((b) => b.slug === s)?.name ?? s
}

function bosstiaryDisplayName(catalog: PublicWikiCatalog | null, slug: string | undefined): string {
  const s = slug?.trim()
  if (!s) return '—'
  return catalog?.bosstiary.find((b) => b.slug === s)?.name ?? s
}

function sortedBestiaryEntries(p: BestiaryProgress, catalog: PublicWikiCatalog | null) {
  return [...p.entries].sort(
    (a, b) =>
      a.step - b.step ||
      compareOrdinal(bestiaryDisplayName(catalog, a.slug), bestiaryDisplayName(catalog, b.slug)),
  )
}

function sortedBosstiaryEntries(p: BosstiaryProgress, catalog: PublicWikiCatalog | null) {
  return [...p.entries].sort(
    (a, b) =>
      a.step - b.step ||
      compareOrdinal(bosstiaryDisplayName(catalog, a.slug), bosstiaryDisplayName(catalog, b.slug)),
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
      <p key="b" className="text-xs">
        <span>{t('bestiary')}</span> {bestiary.entries.length}{' '}
        {t('creatures')} ·{' '}
        {BESTIARY_STEP_ORDER.map((s) => t('compactStep', { step: s, count: c[s] })).join(' · ')}
      </p>,
    )
  }
  if (bosstiary?.entries.length) {
    const c = bosstiaryCountsByStep(bosstiary)
    lines.push(
      <p key="bs" className="text-xs">
        <span>{t('bosstiary')}</span> {bosstiary.entries.length}{' '}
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
        <Card
          key={label}
          className="w-auto min-w-0 p-0"
        >
          <CardContent className="px-2.5 py-1.5 text-center font-sans">
            <div className="text-xs">{label}</div>
            <div className="font-mono text-sm tabular-nums">{counts[i]}</div>
          </CardContent>
        </Card>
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

function mergedCharacterRarityPct(
  mergePopulationPct: ReturnType<typeof useMergedPopulationPctGetter>,
  metric: RarityCatalogMetric,
  key: string | null | undefined,
  primary: number | null | undefined,
): number {
  const k = key?.trim() || null
  return mergePopulationPct(metric, k, primary) ?? 0
}

export type CharacterViewProps = {
  character: PublicCharacter
  /** Tibia client achievement id + source; mapped to TibiaWiki display name, spoiler tooltip, etc. inside the view. */
  achievements: AchievementIdSourceRow[]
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
  const ts = useTranslations('snapshot')
  const tc = useTranslations('common')
  const preview = resolveCharacterOutfitPreview(character.outfit)
  const catalog = useTibiaWikiCatalog()
  const mergePopulationPct = useMergedPopulationPctGetter()
  const rarity = character.rarityPopulationPcts
  const achievementRows = useMemo(() => {
    const enriched = enrichAchievementRowsFromCatalog(achievements, catalog)
    return [...enriched].sort((a, b) => compareOrdinal(a.displayName, b.displayName))
  }, [achievements, catalog])
  const mountLabel = useMemo(() => {
    const id = character.outfit?.mountId?.trim()
    if (!id) return null
    const m = catalog?.mounts.find((x) => x.mount_client_ids.includes(id))
    return m?.name ?? t('mountFallback', { id })
  }, [catalog, character.outfit?.mountId, t])
  const equippedTradeOutfitRarityPct = useMemo(() => {
    if (outfitPreview !== 'staticTrade' || !preview) return null
    return bazaarOutfitListingPopulationPct(
      String(preview.lookTypeId),
      preview.addons,
      rarity,
      mergePopulationPct,
      catalog?.outfits ?? [],
      character.sex ?? null,
    )
  }, [
    outfitPreview,
    preview?.lookTypeId,
    preview?.addons,
    character.sex,
    rarity,
    mergePopulationPct,
    catalog?.outfits,
  ])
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
        <Card className="gap-0 py-0 sm:gap-0 sm:py-0">
          <CardContent className="overflow-hidden p-0">
            <CharacterCardCompactLayout
              character={cardModel}
              transpose
              previewSize={CHARACTER_CARD_OUTFIT_PREVIEW_PX}
              outfitPreview={outfitPreview}
              outfitRarityPopulationPct={equippedTradeOutfitRarityPct}
            />
          </CardContent>
        </Card>
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap gap-1.5 text-xs">
            {achievementRows.length > 0 ? (
              <span>
                {achievementRows.length === 1
                  ? t('achievementCount', { count: achievementRows.length })
                  : t('achievementCountPlural', { count: achievementRows.length })}
              </span>
            ) : null}
          </div>
          {achievementRows.length > 0 ? (
            <p className="text-xs line-clamp-3">
              {achievementRows.slice(0, 8).map((row, i) => {
                const achPct = mergedCharacterRarityPct(
                  mergePopulationPct,
                  'achievement',
                  row.achievementId,
                  rarity?.achievement?.[row.achievementId],
                )
                return (
                <span key={`${row.achievementId}-${row.source}`}>
                  {i > 0 ? <span> · </span> : null}
                  <AchievementSpoilerTooltip spoiler={row.spoiler}>
                    <span className={cn(bazaarRarityTextClass(achPct))}>{row.displayName}</span>
                  </AchievementSpoilerTooltip>
                </span>
                )
              })}
              {achievementRows.length > 8 ? (
                <span>
                  {' '}
                  · +{achievementRows.length - 8}
                </span>
              ) : null}
            </p>
          ) : null}
          {skillEntries.length > 0 ? (
            <p className="text-xs line-clamp-2">
              {skillEntries
                .slice(0, 4)
                .map(([k, v]) => `${skillLabel(k)} ${v}`)
                .join(' · ')}
              {skillEntries.length > 4 ? '…' : ''}
            </p>
          ) : null}
        </div>
        {(character.bestiary?.entries.length || character.bosstiary?.entries.length) ? (
          <div className="space-y-1 pt-2">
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
  const listingImbuementCount = character.imbuements?.length ?? 0
  const listingQuestCount = character.quests?.length ?? 0
  const listingQuestTotal = catalog?.quests.length ?? 0
  const listingTableScrollClass = cn(
    isDialog ? 'max-h-[min(34vh,16rem)] overflow-y-auto' : 'max-h-96 overflow-y-auto',
  )

  return (
    <div
      className={cn(
        isDialog ? 'space-y-5 md:space-y-6' : 'space-y-10 md:space-y-12',
        className,
      )}
    >
      <div
        className={cn('relative space-y-3', isDialog ? 'p-3 sm:p-3.5' : 'p-4 sm:p-5')}
      >
        <p className="text-xs">{t('overview')}</p>
        {character.completeness != null ? (
          <div className="max-w-xs">
            <CharacterCompletenessDisplay completeness={character.completeness} />
          </div>
        ) : null}
        <Card className="relative gap-0 py-0 sm:gap-0 sm:py-0">
          {overviewMenu ? (
            <div
              data-character-card-menu
              className="pointer-events-auto absolute end-2 top-2 z-30"
              onClick={(e) => e.stopPropagation()}
            >
              {overviewMenu}
            </div>
          ) : null}
          <CardContent
            className={cn(
              'overflow-hidden p-0',
              overviewMenu && 'p-2 sm:p-2.5 md:p-3',
            )}
          >
            <CharacterCardCompactLayout
              character={cardModel}
              transpose
              previewSize={CHARACTER_CARD_OUTFIT_PREVIEW_PX}
              omitOuterPadding={Boolean(overviewMenu)}
              outfitPreview={outfitPreview}
              outfitRarityPopulationPct={equippedTradeOutfitRarityPct}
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
          <Card className="gap-0 py-0 sm:gap-0 sm:py-0">
            <CardContent className="pt-6">
              <div className="flex flex-col gap-6 sm:flex-row sm:gap-10">
                <div className="flex shrink-0 flex-col items-center gap-2 sm:items-start">
                  <Card
                    className="overflow-hidden p-0"
                    style={{
                      width: CHARACTER_CARD_OUTFIT_PREVIEW_PX,
                      height: CHARACTER_CARD_OUTFIT_PREVIEW_PX,
                    }}
                  >
                    <CardContent className="flex h-full items-center justify-center p-0">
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
                        <span className="flex h-full items-center justify-center px-2 text-center text-sm">
                          {t('noOutfit')}
                        </span>
                      )}
                    </CardContent>
                  </Card>
                </div>
                <dl className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2">
                  <div>
                    <dt className="text-xs font-medium text-muted-foreground">{t('sex')}</dt>
                    <dd className="text-sm">{character.sex ?? '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-muted-foreground">{t('outfitLookTypeId')}</dt>
                    <dd className="text-sm break-all tabular-nums">{character.outfit?.id ?? '—'}</dd>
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
          <Card className="overflow-hidden gap-0 py-0 sm:gap-0 sm:py-0">
            <CardContent
              className={cn(
                isDialog ? 'p-3 sm:p-3.5' : 'p-4 sm:p-5',
                'font-sans',
              )}
            >
              <CharacterSkillBars skills={character.skills} density="comfortable" />
            </CardContent>
          </Card>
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
        <Card className="overflow-hidden gap-0 py-0 sm:gap-0 sm:py-0">
          <CardContent className="p-0">
            <details className="group" open={achievementRows.length > 0}>
            <summary
              className={cn(
                'flex cursor-pointer list-none items-start justify-between gap-3 font-sans [&::-webkit-details-marker]:hidden',
                isDialog ? 'px-3 py-2 sm:px-4' : 'px-4 py-3 sm:px-5',
              )}
            >
              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="text-sm">
                  {achievementRows.length > 0 ? t('fullTable') : t('nothingYet')}
                </p>
                <p className="text-xs">
                  {achievementRows.length > 0
                    ? t('collapseHint')
                    : t('ownersHint')}
                </p>
              </div>
              <ChevronDown
                aria-hidden
                className="mt-0.5 h-5 w-5 shrink-0 transition-transform duration-200 group-open:rotate-180"
              />
            </summary>
            {achievementRows.length > 0 ? (
              <div
                className={cn(
                  'px-2 pb-3 pt-2 sm:px-4',
                  isDialog && 'pb-2',
                  'font-sans text-xs antialiased',
                )}
              >
                <div
                  className={cn(
                    'w-full overflow-x-auto',
                    isDialog
                      ? 'max-h-[min(38vh,22rem)] overflow-y-auto'
                      : '',
                  )}
                >
                  <Table className="w-full">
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
                      {achievementRows.map((row) => {
                        const achPct = mergedCharacterRarityPct(
                          mergePopulationPct,
                          'achievement',
                          row.achievementId,
                          rarity?.achievement?.[row.achievementId],
                        )
                        return (
                        <TableRow
                          key={`${row.achievementId}-${row.source}`}
                          className={bazaarRarityTableRowClass(achPct)}
                        >
                          <TableCell className={cn('text-sm', bazaarRarityTextClass(achPct))}>
                            <AchievementSpoilerTooltip spoiler={row.spoiler}>
                              <span>{row.displayName}</span>
                            </AchievementSpoilerTooltip>
                          </TableCell>
                          <TableCell className="text-xs tabular-nums">
                            {row.grade ?? '—'}
                          </TableCell>
                          <TableCell>
                            {row.secret ? (
                              <Badge variant="outline" className="text-xs">
                                {t('secretBadge')}
                              </Badge>
                            ) : (
                              <span className="text-xs">—</span>
                            )}
                          </TableCell>
                          <TableCell
                            className="max-w-md text-xs"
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
                            <Badge variant={sourceVariant[row.source]} className="text-xs">
                              {row.source}
                            </Badge>
                          </TableCell>
                        </TableRow>
                        )
                      })}
                    </TableBody>
                  </Table>
                </div>
              </div>
            ) : (
              <div className="px-4 pb-4 pt-3 font-sans sm:px-5">
                <p className="text-sm">
                  {t('emptyAchievementsBody')}
                </p>
              </div>
            )}
            </details>
          </CardContent>
        </Card>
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
                  <CardTitle>{t('bestiaryCardTitle')}</CardTitle>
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
                      'w-full overflow-auto font-sans text-sm antialiased',
                      isDialog ? 'max-h-[min(34vh,16rem)]' : 'max-h-96',
                    )}
                  >
                    <Table className="w-full">
                      <TableHeader>
                        <TableRow>
                          <TableHead className="w-16">{t('stepCol')}</TableHead>
                          <TableHead className="w-24">{t('kills')}</TableHead>
                          <TableHead>{t('nameCol')}</TableHead>
                          <TableHead className="w-24">{t('mastery')}</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {sortedBestiaryEntries(character.bestiary, catalog).map((row, i) => {
                          const bk = row.slug?.trim() || null
                          const bestiaryPct = mergedCharacterRarityPct(
                            mergePopulationPct,
                            'bestiary',
                            bk,
                            bk ? rarity?.bestiary?.[bk] : undefined,
                          )
                          const displayName = bestiaryDisplayName(catalog, row.slug)
                          return (
                          <TableRow
                            key={`${row.slug ?? displayName}-${row.step}-${i}`}
                            className={bazaarRarityTableRowClass(bestiaryPct)}
                          >
                            <TableCell className="tabular-nums">
                              {row.step}
                            </TableCell>
                            <TableCell className="font-mono text-xs tabular-nums">
                              {row.kills.toLocaleString()}
                            </TableCell>
                            <TableCell className={cn('text-sm', bazaarRarityTextClass(bestiaryPct))}>
                              {displayName}
                            </TableCell>
                            <TableCell>
                              {row.masteryUnlocked ? (
                                <Badge variant="secondary" className="text-xs">
                                  {tc('yes')}
                                </Badge>
                              ) : (
                                <span className="text-xs">—</span>
                              )}
                            </TableCell>
                          </TableRow>
                          )
                        })}
                      </TableBody>
                    </Table>
                  </div>
                </CardContent>
              </Card>
            ) : null}
            {character.bosstiary != null && character.bosstiary.entries.length > 0 ? (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle>{t('bosstiaryCardTitle')}</CardTitle>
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
                      'w-full overflow-auto font-sans text-sm antialiased',
                      isDialog ? 'max-h-[min(34vh,16rem)]' : 'max-h-96',
                    )}
                  >
                    <Table className="w-full">
                      <TableHeader>
                        <TableRow>
                          <TableHead className="w-16">{t('stepCol')}</TableHead>
                          <TableHead className="w-24">{t('kills')}</TableHead>
                          <TableHead>{t('nameCol')}</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {sortedBosstiaryEntries(character.bosstiary, catalog).map((row, i) => {
                          const sk = row.slug?.trim() || null
                          const bosstiaryPct = mergedCharacterRarityPct(
                            mergePopulationPct,
                            'bosstiary',
                            sk,
                            sk ? rarity?.bosstiary?.[sk] : undefined,
                          )
                          const displayName = bosstiaryDisplayName(catalog, row.slug)
                          return (
                          <TableRow
                            key={`${row.slug ?? displayName}-${row.step}-${i}`}
                            className={bazaarRarityTableRowClass(bosstiaryPct)}
                          >
                            <TableCell className="tabular-nums">
                              {row.step}
                            </TableCell>
                            <TableCell className="font-mono text-xs tabular-nums">
                              {row.kills.toLocaleString()}
                            </TableCell>
                            <TableCell className={cn('text-sm', bazaarRarityTextClass(bosstiaryPct))}>
                              {displayName}
                            </TableCell>
                          </TableRow>
                          )
                        })}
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
            <div className={cn(isDialog ? 'p-3 sm:p-4' : 'p-4 sm:p-6')}>
              <CharacterListingServicesContent c={character} />
            </div>
          </SiteSection>
          {listingImbuementCount > 0 ? (
            <SiteSection
              size={sectionSize}
              icon={Sparkles}
              eyebrow={t('storeEyebrow')}
              title={ts('imbuements')}
              description={`${listingImbuementCount}/${BAZAAR_IMBUEMENT_TYPES_TOTAL}`}
            >
              <Card className="overflow-hidden gap-0 py-0 sm:gap-0 sm:py-0">
                <CardContent className="p-0">
                  <div
                    className={cn(
                      'px-2 pb-3 pt-2 sm:px-4',
                      isDialog && 'pb-2',
                      'font-sans text-xs antialiased',
                    )}
                  >
                    <CharacterListingImbuementsTable
                      character={character}
                      scrollClassName={listingTableScrollClass}
                    />
                  </div>
                </CardContent>
              </Card>
            </SiteSection>
          ) : null}
          {listingQuestCount > 0 ? (
            <SiteSection
              size={sectionSize}
              icon={Flag}
              eyebrow={t('storeEyebrow')}
              title={ts('questsFlags')}
              description={`${listingQuestCount}/${listingQuestTotal}`}
            >
              <Card className="overflow-hidden gap-0 py-0 sm:gap-0 sm:py-0">
                <CardContent className="p-0">
                  <div
                    className={cn(
                      'px-2 pb-3 pt-2 sm:px-4',
                      isDialog && 'pb-2',
                      'font-sans text-xs antialiased',
                    )}
                  >
                    <CharacterListingQuestsTable
                      character={character}
                      scrollClassName={listingTableScrollClass}
                    />
                  </div>
                </CardContent>
              </Card>
            </SiteSection>
          ) : null}
          <SiteSection
            size={sectionSize}
            icon={Package}
            eyebrow={t('storeEyebrow')}
            title={t('storeTitle')}
            description={t('storeDescription')}
          >
            <div className={cn(isDialog ? 'p-3 sm:p-4' : 'p-4 sm:p-6')}>
              <CharacterListingStoreExtrasContent c={character} />
            </div>
          </SiteSection>
        </>
      ) : null}

    </div>
  )
}
