'use client'

import { useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Link, useRouter } from '@/i18n/navigation'
import { authClient } from '@/lib/auth-client'
import { api } from '@/lib/api'
import { CharacterCard } from '@/components/character-card'
import type { CharacterCardModel } from '@/components/character-card-types'
import { CharacterCardAccountMenu } from '@/components/character-card-menus'
import { AccountDialog } from '@/components/account-dialog'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'

type ObserverConnectionPublic = {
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

type ObserverMeResponse =
  | {
      connected: false
      websiteConnectUrl: string
      maxWorlds: number
    }
  | {
      connected: true
      connection: ObserverConnectionPublic
    }

type CoverageResponse = {
  coveredCount: number
  activeConnections: number
}

export default function AccountPage() {
  const t = useTranslations('account')
  const tc = useTranslations('common')
  const router = useRouter()
  const { data: session, isPending } = authClient.useSession()
  const [characters, setCharacters] = useState<CharacterCardModel[]>([])
  const [loadError, setLoadError] = useState<string | null>(null)
  const [newCharacterName, setNewCharacterName] = useState('')
  const [addCharacterLoading, setAddCharacterLoading] = useState(false)
  const [addCharacterError, setAddCharacterError] = useState<string | null>(null)
  const [addCharacterOpen, setAddCharacterOpen] = useState(false)

  const [observer, setObserver] = useState<ObserverMeResponse | null>(null)
  const [observerError, setObserverError] = useState<string | null>(null)
  const [accessToken, setAccessToken] = useState('')
  const [observerBusy, setObserverBusy] = useState(false)
  const [coverage, setCoverage] = useState<CoverageResponse | null>(null)

  useEffect(() => {
    if (!session?.user) return
    void (async () => {
      setLoadError(null)
      const res = await api<{ characters: CharacterCardModel[] }>(
        '/me/characters',
      )
      if (res.error) setLoadError(res.error)
      else if (res.data?.characters) setCharacters(res.data.characters)
    })()
  }, [session?.user])

  useEffect(() => {
    if (!session?.user) return
    void (async () => {
      setObserverError(null)
      const [me, cov] = await Promise.all([
        api<ObserverMeResponse>('/me/observer'),
        api<CoverageResponse>('/observer/coverage'),
      ])
      if (me.error) setObserverError(t('observerLoadError'))
      else if (me.data) setObserver(me.data)
      if (cov.data) setCoverage(cov.data)
    })()
  }, [session?.user, t])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const hash = window.location.hash
    if (hash === '#add-character') {
      setAddCharacterOpen(true)
      router.replace('/account')
    }
  }, [session?.user, router])

  async function addCharacter(e: React.FormEvent) {
    e.preventDefault()
    if (!session?.user) return
    setAddCharacterError(null)
    setAddCharacterLoading(true)
    const res = await api<{
      character: { id: string; name: string }
      verificationToken: string
      instructions: string
    }>('/characters', {
      method: 'POST',
      body: JSON.stringify({ name: newCharacterName }),
    })
    setAddCharacterLoading(false)
    if (res.error) {
      setAddCharacterError(res.error)
      return
    }
    setNewCharacterName('')
    setLoadError(null)
    setAddCharacterOpen(false)
    const list = await api<{ characters: CharacterCardModel[] }>('/me/characters')
    if (list.data?.characters) setCharacters(list.data.characters)
  }

  async function connectObserver(e: React.FormEvent) {
    e.preventDefault()
    if (!session?.user) return
    setObserverBusy(true)
    setObserverError(null)
    const res = await api<ObserverMeResponse>('/me/observer/connect', {
      method: 'POST',
      body: JSON.stringify({ accessToken }),
    })
    setObserverBusy(false)
    if (res.error) {
      if (res.error === 'observer_not_configured') {
        setObserverError(t('observerNotConfigured'))
      } else {
        setObserverError(t('observerConnectError'))
      }
      return
    }
    setAccessToken('')
    if (res.data) setObserver(res.data)
    const cov = await api<CoverageResponse>('/observer/coverage')
    if (cov.data) setCoverage(cov.data)
  }

  async function disconnectObserver() {
    if (!session?.user) return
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
    const me = await api<ObserverMeResponse>('/me/observer')
    if (me.data) setObserver(me.data)
    const cov = await api<CoverageResponse>('/observer/coverage')
    if (cov.data) setCoverage(cov.data)
  }

  if (isPending) {
    return (
      <p className="text-muted-foreground animate-pulse">{t('loadingSession')}</p>
    )
  }

  if (!session?.user) {
    return (
      <div className="mx-auto max-w-lg">
        <Card>
          <CardHeader>
            <CardTitle className="text-xl">{t('signInRequired')}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Button asChild>
              <Link href="/login">{tc('signIn')}</Link>
            </Button>
            <Button asChild variant="secondary">
              <Link href="/register">{tc('register')}</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  const connectUrl =
    observer?.connected === false
      ? observer.websiteConnectUrl
      : observer?.connected
        ? observer.connection.websiteConnectUrl
        : 'https://www.tibia.com/account/?subtopic=accountmanagement&page=tibiaobserver&step=showconnecttibiaobservertoken&source=tibiaobserver&rejectcookies='

  return (
    <div className="mx-auto w-full max-w-screen-2xl space-y-6 sm:space-y-8 md:space-y-10">
      <PageHeader eyebrow={t('eyebrow')} title={t('title')} />

      <FieldDescription className="-mt-6 break-all">{session.user.email}</FieldDescription>

      <AccountDialog
        open={addCharacterOpen}
        onOpenChange={setAddCharacterOpen}
        title={t('addCharacterTitle')}
        description={t('addCharacterDescription')}
      >
        <form onSubmit={addCharacter} className="flex flex-col gap-4">
          <Field orientation="vertical" className="gap-2">
            <FieldLabel htmlFor="account-new-char-modal">{t('characterName')}</FieldLabel>
            <Input
              id="account-new-char-modal"
              placeholder={t('characterPlaceholder')}
              value={newCharacterName}
              onChange={(e) => setNewCharacterName(e.target.value)}
              required
            />
          </Field>
          {addCharacterError ? (
            <Alert variant="destructive">
              <AlertDescription>{addCharacterError}</AlertDescription>
            </Alert>
          ) : null}
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setAddCharacterOpen(false)}
            >
              {tc('cancel')}
            </Button>
            <Button type="submit" disabled={addCharacterLoading}>
              {addCharacterLoading ? t('adding') : t('add')}
            </Button>
          </div>
        </form>
      </AccountDialog>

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
            })}
          </p>
        ) : null}
        {observerError ? (
          <Alert variant="destructive">
            <AlertDescription>{observerError}</AlertDescription>
          </Alert>
        ) : null}
        {observer?.connected ? (
          <Card>
            <CardContent className="flex flex-col gap-3 py-6">
              <p className="text-sm font-medium text-foreground">{t('observerConnected')}</p>
              <p className="text-sm text-muted-foreground">
                {t('observerStatus', { status: observer.connection.status })}
              </p>
              <p className="text-sm text-muted-foreground">
                {observer.connection.worlds.length > 0
                  ? t('observerWorlds', {
                      worlds: observer.connection.worlds.join(', '),
                    })
                  : t('observerNoWorlds')}
              </p>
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
                <Button type="submit" disabled={observerBusy || !accessToken.trim()}>
                  {observerBusy ? t('observerConnecting') : t('observerConnect')}
                </Button>
              </form>
            </CardContent>
          </Card>
        )}
      </section>

      <section id="add-character" className="space-y-4 scroll-mt-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h2 className="text-xl font-bold tracking-tight text-foreground md:text-2xl">
            {t('addCharacterSectionTitle')}
          </h2>
          <Button
            type="button"
            className="shrink-0"
            onClick={() => {
              setAddCharacterError(null)
              setAddCharacterOpen(true)
            }}
          >
            {t('addCharacterTitle')}
          </Button>
        </div>
      </section>

      <section id="your-characters" className="space-y-4 scroll-mt-8">
        <h2 className="text-xl font-bold tracking-tight text-foreground md:text-2xl">{t('yourCharacters')}</h2>
        {loadError ? (
          <p className="text-sm text-destructive">{loadError}</p>
        ) : null}

        {characters.length === 0 && !loadError ? (
          <Card>
            <CardContent className="flex flex-col items-center gap-3 py-8 text-center sm:py-12">
              <p className="text-muted-foreground">{t('noCharacters')}</p>
              <Button
                type="button"
                variant="outline"
                className="shrink-0"
                onClick={() => {
                  setAddCharacterError(null)
                  setAddCharacterOpen(true)
                }}
              >
                {t('addACharacter')}
              </Button>
            </CardContent>
          </Card>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-1 lg:grid-cols-2">
            {characters.map((c) => (
              <li key={c.id}>
                <CharacterCard
                  variant="account"
                  character={c}
                  menu={<CharacterCardAccountMenu character={c} />}
                />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
