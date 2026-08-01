'use client'

import { useLocale, useTranslations } from 'next-intl'
import { useEffect, useMemo, useState } from 'react'
import type { BossChances } from '@tibia-true-face/shared'
import { BossCheckTimers } from '@/app/bosses/boss-check-timers'
import { BossTrackerView } from '@/app/bosses/boss-tracker-view'
import { MiniWorldChangesList } from '@/app/mini-world-changes/mini-world-changes-list'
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
import type { MiniWorldChangeWorldDto } from '@/lib/server/mini-world-changes-cached'
import { DEFAULT_WORLD_TAB, type WorldTab } from './world-tabs'

const NONE_WORLD = '__none__'

type Props = {
  worldNames: string[]
  selectedWorld: string | null
  initialTab: WorldTab
  mwcWorlds: MiniWorldChangeWorldDto[]
  bossChances: BossChances | null
}

function formatBootLabel(iso: string | null, locale: string, fallback: string): string {
  if (!iso) return fallback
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
  bossChances,
}: Props) {
  const t = useTranslations('worlds')
  const tBoss = useTranslations('bossTracker')
  const tMwc = useTranslations('miniWorldChanges')
  const locale = useLocale()
  const router = useRouter()
  const [tab, setTab] = useState<WorldTab>(initialTab)
  const [filter, setFilter] = useState('')

  useEffect(() => {
    setTab(initialTab)
  }, [initialTab])

  const sortedWorlds = useMemo(
    () => [...worldNames].sort((a, b) => a.localeCompare(b)),
    [worldNames],
  )

  const q = filter.trim().toLowerCase()
  const filteredWorlds = useMemo(
    () => (q ? sortedWorlds.filter((w) => w.toLowerCase().includes(q)) : sortedWorlds),
    [sortedWorlds, q],
  )

  const selectedMwc = useMemo(() => {
    if (!selectedWorld) return null
    const key = selectedWorld.toLowerCase()
    return mwcWorlds.find((w) => w.worldName.toLowerCase() === key) ?? null
  }, [mwcWorlds, selectedWorld])

  const bootLabel = formatBootLabel(
    selectedMwc?.bootDetectedAt ?? null,
    locale,
    t('bootUnknown'),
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

  return (
    <div className="mx-auto max-w-screen-lg space-y-6 px-3 py-6 sm:px-5 md:py-10">
      <PageHeader
        eyebrow={t('eyebrow')}
        title={selectedWorld ? t('titleWithWorld', { world: selectedWorld }) : t('title')}
        description={
          selectedWorld
            ? t('descriptionWithWorld', { boot: bootLabel })
            : t('description')
        }
      />

      <Card>
        <CardContent className="grid gap-4 pt-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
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
            </Field>
          </div>
          {selectedWorld ? (
            <div className="flex flex-col gap-2 sm:items-end">
              <p className="text-sm">
                <span className="text-muted-foreground">{t('bootLabel')}: </span>
                <span className="font-mono tabular-nums">{bootLabel}</span>
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onWorldChange(NONE_WORLD)}
              >
                {t('clearWorld')}
              </Button>
            </div>
          ) : (
            <FieldDescription className="sm:max-w-xs sm:text-right">
              {t('noWorldHint')}
            </FieldDescription>
          )}
        </CardContent>
      </Card>

      <Tabs value={tab} onValueChange={onTabChange}>
        <TabsList aria-label={t('tabsLabel')}>
          <TabsTrigger value="checker">{t('tabChecker')}</TabsTrigger>
          <TabsTrigger value="bosses">{t('tabBosses')}</TabsTrigger>
          <TabsTrigger value="mwc">{t('tabMwc')}</TabsTrigger>
        </TabsList>

        <TabsContent value="checker">
          <BossCheckTimers world={selectedWorld} />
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
      </Tabs>
    </div>
  )
}
