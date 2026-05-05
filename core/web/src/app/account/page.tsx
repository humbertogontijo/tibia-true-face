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
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'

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
            <CardDescription>
              {t('signInDescription')}
            </CardDescription>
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

  return (
    <div className="mx-auto w-full max-w-screen-2xl space-y-6 sm:space-y-8 md:space-y-10">
      <PageHeader
        eyebrow={t('eyebrow')}
        title={t('title')}
        description={t('description')}
      />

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

      <section id="add-character" className="space-y-4 scroll-mt-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-xl font-bold tracking-tight text-foreground md:text-2xl">{t('addCharacterSectionTitle')}</h2>
            <p className="max-w-4xl text-sm text-muted-foreground">
              {t('addCharacterSectionDescription')}
            </p>
          </div>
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
