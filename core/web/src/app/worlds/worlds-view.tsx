'use client'

import { useLocale, useTranslations } from 'next-intl'
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  formatServerBootTime,
  parseServerBootTime,
  type BossChances,
  type ServerBootTime,
} from '@tibia-true-face/shared'
import { Pencil, RotateCcw } from 'lucide-react'
import { BossCheckTimers } from '@/app/bosses/boss-check-timers'
import { BossTrackerView } from '@/app/bosses/boss-tracker-view'
import { MiniWorldChangesList } from '@/app/mini-world-changes/mini-world-changes-list'
import { RaidsList } from '@/app/raids/raids-list'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  Field,
  FieldDescription,
  FieldLabel,
} from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useRouter } from '@/i18n/navigation'
import type { DailyBoostsDto } from '@/lib/server/boosts-cached'
import type { MiniWorldChangeWorldDto } from '@/lib/server/mini-world-changes-cached'
import type { ObserverCoverageDto } from '@/lib/observer-coverage'
import { coverageForWorld } from '@/lib/observer-coverage'
import type { RaidWorldDto } from '@/lib/server/raids-cached'
import {
  clearWorldBootOverride,
  DEFAULT_SERVER_BOOT,
  loadManualServerBoot,
  loadWorldBootOverride,
  resolveServerBoot,
  saveManualServerBoot,
  saveWorldBootOverride,
} from './server-boot'
import { WorldObserverCoverage } from './world-observer-coverage'
import { DEFAULT_WORLD_TAB, type WorldTab } from './world-tabs'

const NONE_WORLD = '__none__'

type Props = {
  worldNames: string[]
  selectedWorld: string | null
  initialTab: WorldTab
  mwcWorlds: MiniWorldChangeWorldDto[]
  raidWorlds: RaidWorldDto[]
  boosts: DailyBoostsDto
  coverage: ObserverCoverageDto
  bossChances: BossChances | null
}

function formatBootClock(time: ServerBootTime): string {
  return formatServerBootTime(time)
}

function formatBootDetectedLabel(iso: string, locale: string): string {
  try {
    return new Intl.DateTimeFormat(locale, {
      dateStyle: 'medium',
      timeStyle: 'medium',
      hour12: false,
    }).format(new Date(iso))
  } catch {
    return iso
  }
}

export function WorldsView({
  worldNames,
  selectedWorld,
  initialTab,
  mwcWorlds,
  raidWorlds,
  boosts,
  coverage,
  bossChances,
}: Props) {
  const t = useTranslations('worlds')
  const tBoss = useTranslations('bossTracker')
  const tMwc = useTranslations('miniWorldChanges')
  const tRaids = useTranslations('raids')
  const locale = useLocale()
  const router = useRouter()
  const [tab, setTab] = useState<WorldTab>(initialTab)
  const [filter, setFilter] = useState('')
  const [manualBoot, setManualBoot] = useState<ServerBootTime>(DEFAULT_SERVER_BOOT)
  const [bootInput, setBootInput] = useState(() => formatServerBootTime(DEFAULT_SERVER_BOOT))
  const [overrideBoot, setOverrideBoot] = useState<ServerBootTime | null>(null)
  const [editingBoot, setEditingBoot] = useState(false)
  const [hydrated, setHydrated] = useState(false)

  useEffect(() => {
    setTab(initialTab)
  }, [initialTab])

  const selectedMwc = useMemo(() => {
    if (!selectedWorld) return null
    const key = selectedWorld.toLowerCase()
    return mwcWorlds.find((w) => w.worldName.toLowerCase() === key) ?? null
  }, [mwcWorlds, selectedWorld])

  const worldCoverage = useMemo(
    () => coverageForWorld(coverage, selectedWorld),
    [coverage, selectedWorld],
  )

  const bootDetectedAt = selectedMwc?.bootDetectedAt ?? worldCoverage?.bootDetectedAt ?? null

  const boostsAvailable =
    coverage.boosts.available ||
    Boolean(boosts.boostedCreature?.name) ||
    Boolean(boosts.boostedBoss?.name)

  useEffect(() => {
    const manual = loadManualServerBoot()
    setManualBoot(manual)
    setBootInput(formatServerBootTime(manual))
    setHydrated(true)
  }, [])

  useEffect(() => {
    if (!hydrated) return
    if (!selectedWorld || !bootDetectedAt) {
      setOverrideBoot(null)
      setEditingBoot(false)
      return
    }
    setOverrideBoot(loadWorldBootOverride(selectedWorld, bootDetectedAt))
    setEditingBoot(false)
  }, [bootDetectedAt, hydrated, selectedWorld])

  const resolvedBoot = useMemo(
    () =>
      resolveServerBoot({
        world: selectedWorld,
        bootDetectedAt,
        manualBoot,
        override: overrideBoot,
      }),
    [bootDetectedAt, manualBoot, overrideBoot, selectedWorld],
  )

  const resolvedBootKey = formatServerBootTime(resolvedBoot.bootTime)

  useEffect(() => {
    if (!hydrated || editingBoot) return
    setBootInput(resolvedBootKey)
  }, [editingBoot, hydrated, resolvedBootKey])

  const sortedWorlds = useMemo(
    () => [...worldNames].sort((a, b) => a.localeCompare(b)),
    [worldNames],
  )

  const q = filter.trim().toLowerCase()
  const filteredWorlds = useMemo(
    () => (q ? sortedWorlds.filter((w) => w.toLowerCase().includes(q)) : sortedWorlds),
    [sortedWorlds, q],
  )

  const navigate = (
    nextWorld: string | null,
    nextTab: WorldTab,
    mode: 'push' | 'replace' = 'push',
  ) => {
    const params = new URLSearchParams()
    if (nextTab !== DEFAULT_WORLD_TAB) params.set('tab', nextTab)
    const query = params.toString()
    const base = nextWorld
      ? `/worlds/${encodeURIComponent(nextWorld)}`
      : '/worlds'
    const href = query ? `${base}?${query}` : base
    if (mode === 'replace') {
      router.replace(href)
      return
    }
    router.push(href)
  }

  const onWorldChange = (value: string | null) => {
    if (!value || value === NONE_WORLD) {
      navigate(null, tab)
      return
    }
    navigate(value, tab)
  }

  const onTabChange = (value: string) => {
    const next = (value as WorldTab) || DEFAULT_WORLD_TAB
    setTab(next)
    navigate(selectedWorld, next, 'replace')
  }

  const applyBootInput = useCallback(
    (raw: string) => {
      const parsed = parseServerBootTime(raw)
      if (!parsed) return
      setBootInput(formatServerBootTime(parsed))
      if (resolvedBoot.usesManual) {
        setManualBoot(parsed)
        saveManualServerBoot(parsed)
        return
      }
      if (!selectedWorld || !bootDetectedAt) return
      saveWorldBootOverride(selectedWorld, bootDetectedAt, parsed)
      setOverrideBoot(parsed)
      setEditingBoot(false)
    },
    [bootDetectedAt, resolvedBoot.usesManual, selectedWorld],
  )

  const onBootInputChange = (raw: string) => {
    setBootInput(raw)
    const parsed = parseServerBootTime(raw)
    if (!parsed) return
    if (resolvedBoot.usesManual) {
      setManualBoot(parsed)
      saveManualServerBoot(parsed)
    }
  }

  const onBootInputBlur = () => {
    const parsed = parseServerBootTime(bootInput) ?? resolvedBoot.bootTime
    applyBootInput(formatServerBootTime(parsed))
  }

  const onStartEdit = () => {
    setBootInput(formatServerBootTime(resolvedBoot.bootTime))
    setEditingBoot(true)
  }

  const onCancelEdit = () => {
    setBootInput(formatServerBootTime(resolvedBoot.bootTime))
    setEditingBoot(false)
  }

  const onResetOverride = () => {
    if (!selectedWorld) return
    clearWorldBootOverride(selectedWorld)
    setOverrideBoot(null)
    setEditingBoot(false)
    if (resolvedBoot.detectedBoot) {
      setBootInput(formatServerBootTime(resolvedBoot.detectedBoot))
    }
  }

  const showBootEditor = resolvedBoot.usesManual || editingBoot
  const observedLabel = bootDetectedAt
    ? formatBootDetectedLabel(bootDetectedAt, locale)
    : t('bootUnknown')

  return (
    <div className="mx-auto max-w-screen-lg space-y-6 px-3 py-6 sm:px-5 md:py-10">
      <PageHeader
        eyebrow={t('eyebrow')}
        title={selectedWorld ? t('titleWithWorld', { world: selectedWorld }) : t('title')}
        description={selectedWorld ? t('descriptionWithWorld') : t('description')}
      />

      <Card>
        <CardContent className="grid gap-4 pt-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field orientation="vertical" className="gap-1.5">
              <FieldLabel htmlFor="worlds-filter" className="text-xs">
                {t('filterLabel')}
              </FieldLabel>
              <Input
                id="worlds-filter"
                type="search"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder={t('filterPlaceholder')}
                autoComplete="off"
              />
            </Field>
            <Field orientation="vertical" className="gap-1.5">
              <FieldLabel htmlFor="worlds-select" className="text-xs">
                {t('worldLabel')}
              </FieldLabel>
              <div className="flex gap-2">
                <Select
                  value={selectedWorld ?? NONE_WORLD}
                  onValueChange={onWorldChange}
                >
                  <SelectTrigger id="worlds-select" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE_WORLD}>{t('noWorld')}</SelectItem>
                    {(filteredWorlds.length > 0 ? filteredWorlds : sortedWorlds).map((w) => (
                      <SelectItem key={w} value={w}>
                        {w}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {selectedWorld ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="shrink-0"
                    onClick={() => onWorldChange(NONE_WORLD)}
                  >
                    {t('clearWorld')}
                  </Button>
                ) : null}
              </div>
            </Field>
          </div>

          <div className="space-y-1.5 border-t border-border/60 pt-4">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {t('boostsLabel')}
              </p>
              <p className="text-[11px] text-muted-foreground">{t('boostsGlobalHint')}</p>
            </div>
            {boostsAvailable ? (
              <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-2 sm:text-sm">
                <div className="flex flex-wrap gap-x-2">
                  <dt className="text-muted-foreground">{t('boostsCreature')}:</dt>
                  <dd className="font-medium">
                    {boosts.boostedCreature?.name ??
                      coverage.boosts.boostedCreatureName ??
                      t('boostsUnknown')}
                  </dd>
                </div>
                <div className="flex flex-wrap gap-x-2">
                  <dt className="text-muted-foreground">{t('boostsBoss')}:</dt>
                  <dd className="font-medium">
                    {boosts.boostedBoss?.name ??
                      coverage.boosts.boostedBossName ??
                      t('boostsUnknown')}
                  </dd>
                </div>
              </dl>
            ) : (
              <p className="text-sm text-muted-foreground">{t('boostsUnavailable')}</p>
            )}
          </div>

          <div className="grid gap-2 border-t border-border/60 pt-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
            <Field orientation="vertical" className="gap-1.5">
              <FieldLabel htmlFor="worlds-server-boot" className="text-xs">
                {t('bootLabel')}
              </FieldLabel>
              {showBootEditor ? (
                <Input
                  id="worlds-server-boot"
                  type="time"
                  step={1}
                  value={bootInput}
                  onChange={(e) => {
                    onBootInputChange(e.target.value)
                  }}
                  onBlur={onBootInputBlur}
                  className="max-w-xs font-mono"
                />
              ) : (
                <p className="font-mono text-sm tabular-nums" suppressHydrationWarning>
                  {formatBootClock(resolvedBoot.bootTime)}
                  {resolvedBoot.isOverride ? (
                    <span className="ml-2 font-sans text-xs text-muted-foreground">
                      {t('bootEdited')}
                    </span>
                  ) : null}
                </p>
              )}
              <FieldDescription className="text-[11px]">
                {resolvedBoot.usesManual
                  ? selectedWorld
                    ? t('bootMissingHint')
                    : t('bootManualHint')
                  : resolvedBoot.isOverride
                    ? t('bootOverrideHint', { observed: observedLabel })
                    : t('bootObservedHint', { observed: observedLabel })}
              </FieldDescription>
            </Field>

            {!resolvedBoot.usesManual ? (
              <div className="flex flex-wrap gap-2">
                {editingBoot ? (
                  <>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => applyBootInput(bootInput)}
                    >
                      {t('bootSave')}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={onCancelEdit}
                    >
                      {t('bootCancel')}
                    </Button>
                  </>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="gap-1.5"
                    onClick={onStartEdit}
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden />
                    {t('bootEdit')}
                  </Button>
                )}
                {resolvedBoot.isOverride || editingBoot ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="gap-1.5"
                    onClick={onResetOverride}
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden />
                    {t('bootReset')}
                  </Button>
                ) : null}
              </div>
            ) : null}
          </div>

          {selectedWorld && worldCoverage ? (
            <WorldObserverCoverage
              worldName={selectedWorld}
              coverage={worldCoverage}
            />
          ) : null}
        </CardContent>
      </Card>

      <Tabs value={tab} onValueChange={onTabChange}>
        <TabsList aria-label={t('tabsLabel')}>
          <TabsTrigger value="checker">{t('tabChecker')}</TabsTrigger>
          <TabsTrigger value="bosses">{t('tabBosses')}</TabsTrigger>
          <TabsTrigger value="mwc">{t('tabMwc')}</TabsTrigger>
          <TabsTrigger value="raids">{t('tabRaids')}</TabsTrigger>
        </TabsList>

        <TabsContent value="checker">
          <BossCheckTimers bootTime={resolvedBoot.bootTime} />
        </TabsContent>

        <TabsContent value="bosses">
          {selectedWorld && bossChances ? (
            <BossTrackerView
              world={selectedWorld}
              initialChances={bossChances}
            />
          ) : selectedWorld && !bossChances ? (
            <Card>
              <CardContent className="space-y-2 py-8 text-center sm:py-10">
                <h2 className="font-mono text-lg font-bold uppercase">
                  {tBoss('noDataTitle')}
                </h2>
                <p className="text-sm text-muted-foreground">{tBoss('noDataBody')}</p>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardContent className="space-y-2 py-8 text-center sm:py-10">
                <h2 className="font-mono text-lg font-bold uppercase">
                  {t('selectWorldTitle')}
                </h2>
                <p className="text-sm text-muted-foreground">{t('selectWorldBosses')}</p>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="mwc">
          {mwcWorlds.length === 0 ? (
            <Card>
              <CardContent className="space-y-2 py-8 text-center sm:py-10">
                <h2 className="font-mono text-lg font-bold uppercase">
                  {tMwc('emptyTitle')}
                </h2>
                <p className="text-sm text-muted-foreground">{tMwc('emptyBody')}</p>
              </CardContent>
            </Card>
          ) : (
            <MiniWorldChangesList
              worlds={mwcWorlds}
              filterWorld={selectedWorld}
            />
          )}
        </TabsContent>

        <TabsContent value="raids">
          {raidWorlds.length === 0 ? (
            <Card>
              <CardContent className="space-y-2 py-8 text-center sm:py-10">
                <h2 className="font-mono text-lg font-bold uppercase">
                  {tRaids('emptyTitle')}
                </h2>
                <p className="text-sm text-muted-foreground">{tRaids('emptyBody')}</p>
              </CardContent>
            </Card>
          ) : (
            <RaidsList worlds={raidWorlds} filterWorld={selectedWorld} />
          )}
        </TabsContent>
      </Tabs>
    </div>
  )
}
