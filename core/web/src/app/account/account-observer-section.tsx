'use client'

import { useEffect, useMemo, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { Link } from '@/i18n/navigation'
import { api } from '@/lib/api'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { cn } from '@/lib/utils'

export type ObserverConnectionPublic = {
  status: string
  worlds: string[]
  lastOkAt: string | null
  lastError: string | null
  lastRefreshedAt: string | null
  createdAt: string
  updatedAt: string
  websiteConnectUrl: string
  maxWorlds: number
}

export type TrackedWorldState = {
  worldName: string
  activeTitles: string[]
  bootDetectedAt: string | null
  observedAt: string | null
  maxNotificationId: number
}

export type ObserverMeResponse =
  | {
      connected: false
      websiteConnectUrl: string
      maxWorlds: number
      preferredWorlds: string[]
      catalog: string[]
      unavailableWorlds: string[]
      communityCoveredWorlds: string[]
    }
  | {
      connected: true
      connection: ObserverConnectionPublic
      preferredWorlds: string[]
      catalog: string[]
      unavailableWorlds: string[]
      communityCoveredWorlds: string[]
      trackedWorlds: TrackedWorldState[]
    }

export type CoverageResponse = {
  coveredCount: number
  activeConnections: number
  bootDetectedToday: number
  coveredWorlds: string[]
}

function formatWhen(iso: string | null, locale: string, fallback: string): string {
  if (!iso) return fallback
  try {
    return new Intl.DateTimeFormat(locale, {
      dateStyle: 'medium',
      timeStyle: 'short',
      hour12: false,
    }).format(new Date(iso))
  } catch {
    return iso
  }
}

function sameWorldSet(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false
  const keys = new Set(a.map((w) => w.toLowerCase()))
  return b.every((w) => keys.has(w.toLowerCase()))
}

export function AccountObserverSection() {
  const t = useTranslations('account')
  const tMwc = useTranslations('miniWorldChanges')
  const locale = useLocale()

  const [observer, setObserver] = useState<ObserverMeResponse | null>(null)
  const [coverage, setCoverage] = useState<CoverageResponse | null>(null)
  const [observerError, setObserverError] = useState<string | null>(null)
  const [accessToken, setAccessToken] = useState('')
  const [observerBusy, setObserverBusy] = useState(false)
  const [selectedWorlds, setSelectedWorlds] = useState<string[]>([])
  const [worldFilter, setWorldFilter] = useState('')
  const [coverageOpen, setCoverageOpen] = useState(false)

  async function loadObserver() {
    setObserverError(null)
    const [me, cov] = await Promise.all([
      api<ObserverMeResponse>('/me/observer'),
      api<CoverageResponse>('/observer/coverage'),
    ])
    if (me.error) setObserverError(t('observerLoadError'))
    else if (me.data) {
      setObserver(me.data)
      if (me.data.connected) {
        setSelectedWorlds(me.data.connection.worlds)
      }
    }
    if (cov.data) setCoverage(cov.data)
  }

  useEffect(() => {
    void loadObserver()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load once on mount
  }, [])

  const maxWorlds =
    observer?.connected === true
      ? observer.connection.maxWorlds
      : (observer?.maxWorlds ?? 5)

  const preferredKeys = useMemo(
    () => new Set((observer?.preferredWorlds ?? []).map((w) => w.toLowerCase())),
    [observer?.preferredWorlds],
  )
  const unavailableKeys = useMemo(
    () => new Set((observer?.unavailableWorlds ?? []).map((w) => w.toLowerCase())),
    [observer?.unavailableWorlds],
  )
  const selectedKeys = useMemo(
    () => new Set(selectedWorlds.map((w) => w.toLowerCase())),
    [selectedWorlds],
  )

  const filteredCatalog = useMemo(() => {
    const catalog = observer?.catalog ?? []
    const q = worldFilter.trim().toLowerCase()
    if (!q) return catalog
    return catalog.filter((w) => w.toLowerCase().includes(q))
  }, [observer?.catalog, worldFilter])

  const dirty =
    observer?.connected === true &&
    !sameWorldSet(selectedWorlds, observer.connection.worlds)

  function mapObserverError(code: string | undefined): string {
    switch (code) {
      case 'observer_not_configured':
        return t('observerNotConfigured')
      case 'world_taken':
        return t('observerWorldTaken')
      case 'unknown_world':
        return t('observerUnknownWorld')
      case 'too_many':
        return t('observerTooManyWorlds', { max: maxWorlds })
      case 'empty':
        return t('observerEmptyWorlds')
      case 'no_worlds_to_assign':
        return t('observerNoWorldsToAssign')
      case 'not_connected':
        return t('observerNotConnected')
      case 'observer_rules_failed':
        return t('observerRulesFailed')
      default:
        return t('observerConnectError')
    }
  }

  function toggleWorld(world: string) {
    const key = world.toLowerCase()
    if (unavailableKeys.has(key) && !selectedKeys.has(key)) return
    setSelectedWorlds((prev) => {
      const has = prev.some((w) => w.toLowerCase() === key)
      if (has) return prev.filter((w) => w.toLowerCase() !== key)
      if (prev.length >= maxWorlds) return prev
      return [...prev, world].sort((a, b) => a.localeCompare(b))
    })
  }

  async function connectObserver(e: React.FormEvent) {
    e.preventDefault()
    setObserverBusy(true)
    setObserverError(null)
    const res = await api<ObserverMeResponse>('/me/observer/connect', {
      method: 'POST',
      body: JSON.stringify({
        accessToken,
        ...(selectedWorlds.length > 0 ? { worlds: selectedWorlds } : {}),
      }),
    })
    setObserverBusy(false)
    if (res.error) {
      setObserverError(mapObserverError(res.error))
      return
    }
    setAccessToken('')
    if (res.data) {
      setObserver(res.data)
      if (res.data.connected) setSelectedWorlds(res.data.connection.worlds)
    }
    const cov = await api<CoverageResponse>('/observer/coverage')
    if (cov.data) setCoverage(cov.data)
  }

  async function saveWorlds() {
    if (!observer?.connected || selectedWorlds.length === 0) return
    setObserverBusy(true)
    setObserverError(null)
    const res = await api<ObserverMeResponse>('/me/observer/worlds', {
      method: 'PATCH',
      body: JSON.stringify({ worlds: selectedWorlds }),
    })
    setObserverBusy(false)
    if (res.error) {
      setObserverError(mapObserverError(res.error))
      await loadObserver()
      return
    }
    if (res.data) {
      setObserver(res.data)
      if (res.data.connected) setSelectedWorlds(res.data.connection.worlds)
    }
    const cov = await api<CoverageResponse>('/observer/coverage')
    if (cov.data) setCoverage(cov.data)
  }

  async function disconnectObserver() {
    setObserverBusy(true)
    setObserverError(null)
    const res = await api<{ ok: boolean }>('/me/observer/connect', {
      method: 'DELETE',
    })
    setObserverBusy(false)
    if (res.error) {
      setObserverError(t('observerConnectError'))
      return
    }
    setSelectedWorlds([])
    await loadObserver()
  }

  const connectUrl =
    observer?.connected === false
      ? observer.websiteConnectUrl
      : observer?.connected
        ? observer.connection.websiteConnectUrl
        : 'https://www.tibia.com/account/?subtopic=accountmanagement&page=tibiaobserver&step=showconnecttibiaobservertoken&source=tibiaobserver&rejectcookies='

  const communityWorlds =
    coverage?.coveredWorlds ?? observer?.communityCoveredWorlds ?? []

  return (
    <section id="observer" className="space-y-4 scroll-mt-8">
      <h2 className="text-xl font-bold tracking-tight text-foreground md:text-2xl">
        {t('observerSectionTitle')}
      </h2>
      <p className="max-w-2xl text-sm text-muted-foreground">{t('observerDescription')}</p>
      {coverage ? (
        <p className="text-sm text-muted-foreground">
          {t('observerCoverage', {
            count: coverage.coveredCount,
            connections: coverage.activeConnections,
            boots: coverage.bootDetectedToday,
          })}
        </p>
      ) : null}
      {observerError ? (
        <Alert variant="destructive">
          <AlertDescription>{observerError}</AlertDescription>
        </Alert>
      ) : null}

      {observer?.connected ? (
        <div className="space-y-4">
          <Card>
            <CardContent className="flex flex-col gap-3 py-6">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-medium text-foreground">{t('observerConnected')}</p>
                <Badge
                  variant={
                    observer.connection.status === 'active' ? 'secondary' : 'destructive'
                  }
                >
                  {observer.connection.status}
                </Badge>
              </div>
              {observer.connection.lastOkAt ? (
                <p className="text-sm text-muted-foreground">
                  {t('observerLastOk', {
                    when: formatWhen(observer.connection.lastOkAt, locale, '—'),
                  })}
                </p>
              ) : null}
              {observer.connection.lastError ? (
                <p className="text-sm text-destructive">{observer.connection.lastError}</p>
              ) : null}
              <div>
                <Button
                  type="button"
                  variant="outline"
                  disabled={observerBusy}
                  onClick={() => void disconnectObserver()}
                >
                  {observerBusy ? t('observerDisconnecting') : t('observerDisconnect')}
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex flex-col gap-4 py-6">
              <div className="space-y-1">
                <h3 className="text-base font-semibold text-foreground">
                  {t('observerWorldsTitle')}
                </h3>
                <p className="text-sm text-muted-foreground">
                  {t('observerWorldsHint', { max: maxWorlds })}
                </p>
              </div>

              <Field orientation="vertical" className="gap-2 sm:max-w-sm">
                <FieldLabel htmlFor="observer-world-filter">
                  {t('observerWorldFilter')}
                </FieldLabel>
                <Input
                  id="observer-world-filter"
                  value={worldFilter}
                  onChange={(e) => setWorldFilter(e.target.value)}
                  placeholder={t('observerWorldFilterPlaceholder')}
                />
              </Field>

              <p className="text-sm text-muted-foreground">
                {t('observerSelectedCount', {
                  count: selectedWorlds.length,
                  max: maxWorlds,
                })}
              </p>

              {selectedWorlds.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {selectedWorlds.map((w) => (
                    <Badge key={w} variant="secondary">
                      {w}
                    </Badge>
                  ))}
                </div>
              ) : null}

              <div className="max-h-64 overflow-y-auto rounded-md border border-border">
                <ul className="divide-y divide-border">
                  {filteredCatalog.map((world) => {
                    const key = world.toLowerCase()
                    const checked = selectedKeys.has(key)
                    const taken = unavailableKeys.has(key) && !checked
                    const preferred = preferredKeys.has(key)
                    const atCap = !checked && selectedWorlds.length >= maxWorlds
                    const disabled = taken || (atCap && !checked)
                    return (
                      <li key={world}>
                        <Label
                          htmlFor={`observer-world-${key}`}
                          className={cn(
                            'flex cursor-pointer items-center gap-3 px-3 py-2 text-sm',
                            disabled && 'cursor-not-allowed opacity-60',
                          )}
                        >
                          <Checkbox
                            id={`observer-world-${key}`}
                            checked={checked}
                            disabled={disabled}
                            onCheckedChange={() => toggleWorld(world)}
                          />
                          <span className="min-w-0 flex-1 font-medium">{world}</span>
                          {preferred ? (
                            <Badge variant="outline" className="shrink-0 font-normal">
                              {t('observerPreferredBadge')}
                            </Badge>
                          ) : null}
                          {taken ? (
                            <span className="shrink-0 text-xs text-muted-foreground">
                              {t('observerTakenBadge')}
                            </span>
                          ) : null}
                        </Label>
                      </li>
                    )
                  })}
                  {filteredCatalog.length === 0 ? (
                    <li className="px-3 py-6 text-center text-sm text-muted-foreground">
                      {t('observerNoCatalogMatch')}
                    </li>
                  ) : null}
                </ul>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  disabled={
                    observerBusy || !dirty || selectedWorlds.length === 0
                  }
                  onClick={() => void saveWorlds()}
                >
                  {observerBusy ? t('observerSavingWorlds') : t('observerSaveWorlds')}
                </Button>
                {dirty ? (
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={observerBusy}
                    onClick={() =>
                      setSelectedWorlds(
                        observer.connected ? observer.connection.worlds : [],
                      )
                    }
                  >
                    {t('observerResetWorlds')}
                  </Button>
                ) : null}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex flex-col gap-3 py-6">
              <div className="space-y-1">
                <h3 className="text-base font-semibold text-foreground">
                  {t('observerTrackedTitle')}
                </h3>
                <p className="text-sm text-muted-foreground">{t('observerTrackedHint')}</p>
              </div>
              {observer.trackedWorlds.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t('observerNoWorlds')}</p>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{tMwc('world')}</TableHead>
                        <TableHead>{tMwc('activeTitles')}</TableHead>
                        <TableHead>{tMwc('bootDetectedAt')}</TableHead>
                        <TableHead>{tMwc('observedAt')}</TableHead>
                        <TableHead className="w-[1%]">{t('observerNavigate')}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {observer.trackedWorlds.map((w) => (
                        <TableRow key={w.worldName}>
                          <TableCell className="font-semibold">{w.worldName}</TableCell>
                          <TableCell>
                            {w.activeTitles.length > 0 ? (
                              <ul className="list-inside list-disc space-y-0.5 text-sm">
                                {w.activeTitles.map((title) => (
                                  <li key={title}>{title}</li>
                                ))}
                              </ul>
                            ) : (
                              <span className="text-sm text-muted-foreground">
                                {tMwc('noTitles')}
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-sm tabular-nums">
                            {formatWhen(w.bootDetectedAt, locale, tMwc('unknownBoot'))}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-sm tabular-nums text-muted-foreground">
                            {formatWhen(w.observedAt, locale, '—')}
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-col gap-1 sm:flex-row">
                              <Button asChild size="sm" variant="outline">
                                <Link href={`/worlds/${encodeURIComponent(w.worldName)}?tab=mwc`}>
                                  {t('observerOpenMwc')}
                                </Link>
                              </Button>
                              <Button asChild size="sm" variant="ghost">
                                <Link
                                  href={`/worlds/${encodeURIComponent(w.worldName)}?tab=bosses`}
                                >
                                  {t('observerOpenBosses')}
                                </Link>
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      ) : (
        <Card>
          <CardContent className="flex flex-col gap-4 py-6">
            <p className="text-sm text-muted-foreground">{t('observerConnectHint')}</p>
            <div>
              <Button asChild variant="secondary">
                <a href={connectUrl} target="_blank" rel="noopener noreferrer">
                  {t('observerOpenTibia')}
                </a>
              </Button>
            </div>
            <form onSubmit={connectObserver} className="flex flex-col gap-3 sm:max-w-sm">
              <Field orientation="vertical" className="gap-2">
                <FieldLabel htmlFor="observer-access-token">
                  {t('observerAccessToken')}
                </FieldLabel>
                <Input
                  id="observer-access-token"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder={t('observerAccessTokenPlaceholder')}
                  value={accessToken}
                  onChange={(e) => setAccessToken(e.target.value)}
                  required
                  maxLength={8}
                />
              </Field>
              <FieldDescription>{t('observerConnectWorldsHint')}</FieldDescription>
              <Button type="submit" disabled={observerBusy || !accessToken.trim()}>
                {observerBusy ? t('observerConnecting') : t('observerConnect')}
              </Button>
            </form>

            {(observer?.catalog.length ?? 0) > 0 ? (
              <div className="space-y-3 border-t border-border pt-4">
                <div className="space-y-1">
                  <h3 className="text-base font-semibold text-foreground">
                    {t('observerPreselectTitle')}
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    {t('observerPreselectHint', { max: maxWorlds })}
                  </p>
                </div>
                <Field orientation="vertical" className="gap-2 sm:max-w-sm">
                  <FieldLabel htmlFor="observer-world-filter-pre">
                    {t('observerWorldFilter')}
                  </FieldLabel>
                  <Input
                    id="observer-world-filter-pre"
                    value={worldFilter}
                    onChange={(e) => setWorldFilter(e.target.value)}
                    placeholder={t('observerWorldFilterPlaceholder')}
                  />
                </Field>
                <p className="text-sm text-muted-foreground">
                  {t('observerSelectedCount', {
                    count: selectedWorlds.length,
                    max: maxWorlds,
                  })}
                </p>
                <div className="max-h-48 overflow-y-auto rounded-md border border-border">
                  <ul className="divide-y divide-border">
                    {filteredCatalog.map((world) => {
                      const key = world.toLowerCase()
                      const checked = selectedKeys.has(key)
                      const taken = unavailableKeys.has(key)
                      const preferred = preferredKeys.has(key)
                      const atCap = !checked && selectedWorlds.length >= maxWorlds
                      const disabled = taken || atCap
                      return (
                        <li key={world}>
                          <Label
                            htmlFor={`observer-pre-${key}`}
                            className={cn(
                              'flex cursor-pointer items-center gap-3 px-3 py-2 text-sm',
                              disabled && 'cursor-not-allowed opacity-60',
                            )}
                          >
                            <Checkbox
                              id={`observer-pre-${key}`}
                              checked={checked}
                              disabled={disabled}
                              onCheckedChange={() => toggleWorld(world)}
                            />
                            <span className="min-w-0 flex-1 font-medium">{world}</span>
                            {preferred ? (
                              <Badge variant="outline" className="shrink-0 font-normal">
                                {t('observerPreferredBadge')}
                              </Badge>
                            ) : null}
                            {taken ? (
                              <span className="shrink-0 text-xs text-muted-foreground">
                                {t('observerTakenBadge')}
                              </span>
                            ) : null}
                          </Label>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>
      )}

      {communityWorlds.length > 0 ? (
        <Card>
          <CardContent className="flex flex-col gap-3 py-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-1">
                <h3 className="text-base font-semibold text-foreground">
                  {t('observerCommunityTitle')}
                </h3>
                <p className="text-sm text-muted-foreground">{t('observerCommunityHint')}</p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setCoverageOpen((v) => !v)}
              >
                {coverageOpen ? t('observerHideCoverage') : t('observerShowCoverage')}
              </Button>
            </div>
            {coverageOpen ? (
              <ul className="flex flex-wrap gap-2">
                {communityWorlds.map((world) => (
                  <li key={world}>
                    <Button asChild size="sm" variant="outline">
                      <Link href={`/worlds/${encodeURIComponent(world)}?tab=mwc`}>
                        {world}
                      </Link>
                    </Button>
                  </li>
                ))}
              </ul>
            ) : null}
            <div>
              <Button asChild variant="secondary" size="sm">
                <Link href="/worlds?tab=mwc">{t('observerBrowseAllMwc')}</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}
    </section>
  )
}
