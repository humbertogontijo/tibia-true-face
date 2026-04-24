'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { BestiaryProgress, BosstiaryProgress, CharacterOutfit } from '@tibiagram/shared'
import {
  normalizeBestiaryEntrySlug,
  normalizeBosstiaryEntrySlug,
} from '@tibiagram/shared'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { authClient } from '@/lib/auth-client'
import { api } from '@/lib/api'
import { AchievementPasteEditor } from '@/components/achievement-paste-editor'
import { BazaarCatalogMultiSelect } from '@/components/bazaar-catalog-multi-select'
import { OutfitEditor } from '@/components/outfit-editor'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  DEFAULT_TIBIA_OUTFIT_COLORS,
  getLookTypeIdForOutfit,
  inferOutfitSelection,
  parseTibiaColoursOnlyPasteCode,
  parseTibiaOutfitPasteCode,
  tibiaOutfitColorsFromApiArray,
  tibiaOutfitColorsToApiArray,
  type AddonLevel,
  type OutfitGender,
  type TibiaOutfitColors,
} from '@/lib/outfitLookTypes'
import {
  BestiaryInputEditor,
  BosstiaryInputEditor,
  type CatalogPickItem,
} from '@/components/character-compendium-input-editor'
import type { PublicCharacter } from '@/lib/characterProfileTypes'
import { accountCharacterEditPath, publicCharacterPath } from '@/lib/routes'
import { previewAchievementPaste } from './achievement-paste-actions'

function sameSortedSlugs(a: string[], b: string[]) {
  if (a.length !== b.length) return false
  const sa = [...a].sort((x, y) => x.localeCompare(y))
  const sb = [...b].sort((x, y) => x.localeCompare(y))
  return sa.every((v, i) => v === sb[i])
}

function stableBestiaryKey(p: BestiaryProgress): string {
  return JSON.stringify(
    [...p.entries]
      .map((e) => ({ ...e, _k: normalizeBestiaryEntrySlug(e) }))
      .sort((a, b) => a._k.localeCompare(b._k)),
  )
}

function stableBosstiaryKey(p: BosstiaryProgress): string {
  return JSON.stringify(
    [...p.entries]
      .map((e) => ({ ...e, _k: normalizeBosstiaryEntrySlug(e) }))
      .sort((a, b) => a._k.localeCompare(b._k)),
  )
}

type Character = {
  id: string
  name: string
  world: string | null
  level: number | null
  outfit: CharacterOutfit | null
}

type CharacterLoad = 'loading' | 'missing' | 'ok'
type EditGate = 'loading' | 'need_auth' | 'forbidden' | 'ready'

export default function CharacterEditPage() {
  const t = useTranslations('characterEdit')
  const tc = useTranslations('common')
  const params = useParams()
  const router = useRouter()
  const idSegment = params.id as string
  const { data: session, isPending: sessionPending } = authClient.useSession()

  const [characterLoad, setCharacterLoad] = useState<CharacterLoad>('loading')
  const [character, setCharacter] = useState<Character | null>(null)
  const [editGate, setEditGate] = useState<EditGate>('loading')
  const [token, setToken] = useState<string | null>(null)
  const [tokenResolved, setTokenResolved] = useState(false)
  const [paste, setPaste] = useState('')
  const [selectedAchievementSlugs, setSelectedAchievementSlugs] = useState<string[]>([])
  const [savedAchievementSlugs, setSavedAchievementSlugs] = useState<string[]>([])
  const [achievementPickItems, setAchievementPickItems] = useState<CatalogPickItem[]>([])
  const [bestiaryPickItems, setBestiaryPickItems] = useState<CatalogPickItem[]>([])
  const [bosstiaryPickItems, setBosstiaryPickItems] = useState<CatalogPickItem[]>([])
  const [inputBestiary, setInputBestiary] = useState<BestiaryProgress>({ entries: [] })
  const [savedBestiary, setSavedBestiary] = useState<BestiaryProgress>({ entries: [] })
  const [inputBosstiary, setInputBosstiary] = useState<BosstiaryProgress>({ entries: [] })
  const [savedBosstiary, setSavedBosstiary] = useState<BosstiaryProgress>({ entries: [] })
  const [compendiumLoaded, setCompendiumLoaded] = useState(false)
  const achievementParseGen = useRef(0)
  const [outfitIndex, setOutfitIndex] = useState(0)
  const [gender, setGender] = useState<OutfitGender>('male')
  const [addons, setAddons] = useState<AddonLevel>(3)
  const [outfitColors, setOutfitColors] = useState<TibiaOutfitColors>({
    ...DEFAULT_TIBIA_OUTFIT_COLORS,
  })
  const [outfitCodePaste, setOutfitCodePaste] = useState('')
  const [mountId, setMountId] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)

  const idPath = useMemo(
    () => (character ? encodeURIComponent(character.id) : ''),
    [character],
  )

  useEffect(() => {
    let cancelled = false
    async function resolveCharacter() {
      setCharacterLoad('loading')
      setCharacter(null)
      const decoded = (() => {
        try {
          return decodeURIComponent(idSegment)
        } catch {
          return idSegment
        }
      })()

      const byId = await api<Character>(
        `/characters/${encodeURIComponent(decoded)}`,
      )
      if (cancelled) return
      if (byId.data) {
        const canonical = accountCharacterEditPath(byId.data.id)
        if (
          typeof window !== 'undefined' &&
          window.location.pathname !== canonical
        ) {
          router.replace(canonical)
        }
        applyCharacterToState(byId.data)
        setCharacterLoad('ok')
        return
      }

      const byName = await api<Character>(
        `/characters/lookup?name=${encodeURIComponent(decoded)}`,
      )
      if (cancelled) return
      if (byName.data) {
        router.replace(accountCharacterEditPath(byName.data.id))
        return
      }

      setCharacterLoad('missing')
    }

    function applyCharacterToState(ch: Character) {
      setCharacter(ch)
      const o = ch.outfit
      const lookStr = o?.id ?? ''
      const inferred = inferOutfitSelection(lookStr)
      if (inferred) {
        setOutfitIndex(inferred.outfitIndex)
        setGender(inferred.gender)
      } else {
        setOutfitIndex(0)
        setGender('male')
      }
      const a = o?.addons
      setAddons(a === 0 || a === 1 || a === 2 || a === 3 ? a : 3)
      setOutfitColors(tibiaOutfitColorsFromApiArray(o?.colors))
      const mid = o?.mountId?.trim()
      setMountId(mid || null)
    }

    void resolveCharacter()
    return () => {
      cancelled = true
    }
  }, [idSegment, router])

  useEffect(() => {
    if (characterLoad !== 'ok' || !character) {
      setEditGate('loading')
      return
    }
    if (sessionPending) {
      setEditGate('loading')
      return
    }
    if (!session?.user) {
      setEditGate('need_auth')
      return
    }
    let cancelled = false
    void (async () => {
      const res = await api<{ characters: { id: string }[] }>('/me/characters')
      if (cancelled) return
      const mine = res.data?.characters?.some((c) => c.id === character.id)
      setEditGate(mine ? 'ready' : 'forbidden')
    })()
    return () => {
      cancelled = true
    }
  }, [character, characterLoad, session?.user, sessionPending])

  useEffect(() => {
    async function loadMe() {
      if (!character?.id) return
      setTokenResolved(false)
      const res = await api<{
        characters: (Character & {
          verificationToken: string | null
          verifiedAt: string | null
        })[]
      }>('/me/characters')
      const row = res.data?.characters?.find((c) => c.id === character.id)
      if (row && !row.verifiedAt) setToken(row.verificationToken)
      else setToken(null)
      setTokenResolved(true)
    }
    if (session?.user && editGate === 'ready') void loadMe()
    else setTokenResolved(false)
  }, [character?.id, session?.user, editGate])

  const canEditCompendium = editGate === 'ready' && tokenResolved && !token

  useEffect(() => {
    if (!canEditCompendium) return
    if (!character?.id) return
    let cancelled = false
    setCompendiumLoaded(false)
    void (async () => {
      const res = await api<PublicCharacter>(
        `/characters/${encodeURIComponent(character.id)}`,
      )
      if (cancelled || !res.data) return
      const d = res.data
      const slugs = [...(d.inputAchievements ?? [])]
        .filter(Boolean)
        .sort((a, b) => a.localeCompare(b))
      setSelectedAchievementSlugs(slugs)
      setSavedAchievementSlugs(slugs)
      const bi = d.inputBestiary ?? { entries: [] }
      const bo = d.inputBosstiary ?? { entries: [] }
      setInputBestiary(structuredClone(bi))
      setSavedBestiary(structuredClone(bi))
      setInputBosstiary(structuredClone(bo))
      setSavedBosstiary(structuredClone(bo))
      setCompendiumLoaded(true)
    })()
    return () => {
      cancelled = true
    }
  }, [canEditCompendium, character?.id])

  useEffect(() => {
    if (!canEditCompendium) return
    let cancelled = false
    void (async () => {
      const base = '/v1'
      try {
        const [ach, best, boss] = await Promise.all([
          fetch(`${base}/achievements.json`).then((r) => r.json()),
          fetch(`${base}/bestiary.json`).then((r) => r.json()),
          fetch(`${base}/bosstiary.json`).then((r) => r.json()),
        ])
        if (cancelled) return
        setAchievementPickItems(
          Array.isArray(ach)
            ? (ach
                .map((row: { slug?: string; name?: string }) =>
                  row?.slug ? { slug: row.slug, name: row.name ?? row.slug } : null,
                )
                .filter(Boolean) as CatalogPickItem[])
            : [],
        )
        setBestiaryPickItems(
          Array.isArray(best)
            ? (best
                .map((row: { slug?: string; name?: string }) =>
                  row?.slug ? { slug: row.slug, name: row.name ?? row.slug } : null,
                )
                .filter(Boolean) as CatalogPickItem[])
            : [],
        )
        setBosstiaryPickItems(
          Array.isArray(boss)
            ? (boss
                .map((row: { slug?: string; name?: string }) =>
                  row?.slug ? { slug: row.slug, name: row.name ?? row.slug } : null,
                )
                .filter(Boolean) as CatalogPickItem[])
            : [],
        )
      } catch {
        /* ignore */
      }
    })()
    return () => {
      cancelled = true
    }
  }, [canEditCompendium])

  const lookTypeId = useMemo(
    () => getLookTypeIdForOutfit(outfitIndex, gender),
    [outfitIndex, gender],
  )

  useEffect(() => {
    const raw = paste.trim()
    if (!raw) {
      achievementParseGen.current += 1
      return
    }
    const myGen = (achievementParseGen.current += 1)
    const timer = setTimeout(() => {
      void previewAchievementPaste(raw)
        .then((data) => {
          if (myGen !== achievementParseGen.current || !data) return
          const next = [...new Set(data.earnedSlugs)]
            .filter(Boolean)
            .sort((a, b) => a.localeCompare(b))
          setSelectedAchievementSlugs(next)
        })
        .catch(() => {
          /* ignore */
        })
    }, 400)
    return () => {
      clearTimeout(timer)
      achievementParseGen.current += 1
    }
  }, [paste])

  const achievementInputDirty = !sameSortedSlugs(
    selectedAchievementSlugs,
    savedAchievementSlugs,
  )
  const bestiaryInputDirty = stableBestiaryKey(inputBestiary) !== stableBestiaryKey(savedBestiary)
  const bosstiaryInputDirty =
    stableBosstiaryKey(inputBosstiary) !== stableBosstiaryKey(savedBosstiary)

  const outfitDirty = useMemo(() => {
    if (!character) return false
    const o = character.outfit
    const lt = getLookTypeIdForOutfit(outfitIndex, gender)
    const currentLook = lt != null ? String(lt) : ''
    const savedLook = String(o?.id ?? '')
    if (currentLook !== savedLook) return true
    const a = o?.addons
    const savedAddons =
      a === 0 || a === 1 || a === 2 || a === 3 ? a : 3
    if (addons !== savedAddons) return true
    const currentColors = tibiaOutfitColorsToApiArray(outfitColors)
    const savedColors = tibiaOutfitColorsToApiArray(
      tibiaOutfitColorsFromApiArray(o?.colors),
    )
    if (currentColors.some((v, i) => v !== savedColors[i])) return true
    const savedMount = (o?.mountId ?? '').trim() || null
    const currentMount = (mountId ?? '').trim() || null
    return savedMount !== currentMount
  }, [character, outfitIndex, gender, addons, outfitColors, mountId])

  function setOutfitColorSlot(key: keyof TibiaOutfitColors, value: number) {
    setOutfitColors((prev) => ({ ...prev, [key]: value }))
  }

  function applyOutfitFromClientCode() {
    setMsg(null)
    const trimmed = outfitCodePaste.trim()
    if (!trimmed) {
      setMsg('Paste your outfit code from Tibia first.')
      return
    }
    const parsed = parseTibiaOutfitPasteCode(trimmed)
    if (parsed) {
      setOutfitColors(parsed.colorsForApp)
      const sel = inferOutfitSelection(String(parsed.lookTypeId))
      if (!sel) {
        setMsg(
          `Parsed look type ${parsed.lookTypeId} and colours; addons ${parsed.addons}. That look type is not in our outfit list yet.`,
        )
        setAddons(parsed.addons)
        return
      }
      setOutfitIndex(sel.outfitIndex)
      setGender(sel.gender)
      setAddons(parsed.addons)
      const mv = parsed.mount.mountId.value
      setMountId(mv > 0 ? String(mv) : null)
      setMsg('Loaded outfit and colours from “Copy (all)”.')
      return
    }
    const coloursOnly = parseTibiaColoursOnlyPasteCode(trimmed)
    if (coloursOnly) {
      setOutfitColors(coloursOnly.colorsForApp)
      setMsg('Loaded colours from “Copy (colours)”.')
      return
    }
    setMsg(
      'Could not read that code. Use “Copy (all)” or “Copy (colours)” from the Tibia outfit window.',
    )
  }

  async function verify() {
    if (!idPath) return
    setMsg(null)
    const res = await api(`/characters/${idPath}/verify`, { method: 'POST' })
    if (res.error) setMsg(res.error)
    else {
      setMsg(t('verified'))
      setToken(null)
      router.refresh()
    }
  }

  async function saveAchievementInput() {
    if (!idPath) return
    setMsg(null)
    const res = await api(`/characters/${idPath}/input`, {
      method: 'PATCH',
      body: JSON.stringify({
        inputAchievements: selectedAchievementSlugs,
      }),
    })
    if (res.error) setMsg(res.error)
    else {
      const next = [...selectedAchievementSlugs].sort((a, b) => a.localeCompare(b))
      setSavedAchievementSlugs(next)
      setMsg('Achievements saved.')
    }
  }

  async function saveBestiaryInput() {
    if (!idPath) return
    setMsg(null)
    const res = await api(`/characters/${idPath}/input`, {
      method: 'PATCH',
      body: JSON.stringify({ inputBestiary }),
    })
    if (res.error) setMsg(res.error)
    else {
      setSavedBestiary(structuredClone(inputBestiary))
      setMsg(t('bestiarySaved'))
    }
  }

  async function saveBosstiaryInput() {
    if (!idPath) return
    setMsg(null)
    const res = await api(`/characters/${idPath}/input`, {
      method: 'PATCH',
      body: JSON.stringify({ inputBosstiary }),
    })
    if (res.error) setMsg(res.error)
    else {
      setSavedBosstiary(structuredClone(inputBosstiary))
      setMsg(t('bosstiarySaved'))
    }
  }

  async function saveOutfit() {
    if (!idPath) return
    setMsg(null)
    const lt = getLookTypeIdForOutfit(outfitIndex, gender)
    if (lt == null) {
      setMsg(t('invalidOutfit'))
      return
    }
    const res = await api(`/characters/${idPath}/outfit`, {
      method: 'PATCH',
      body: JSON.stringify({
        outfit: {
          id: String(lt),
          addons,
          colors: tibiaOutfitColorsToApiArray(outfitColors),
          mountId: mountId?.trim() ? mountId.trim() : null,
        },
      }),
    })
    if (res.error) setMsg(res.error)
    else {
      setMsg(t('outfitUpdated'))
      const ch = await api<Character>(`/characters/${idPath}`)
      if (ch.data) setCharacter(ch.data)
    }
  }

  if (characterLoad === 'loading') {
    return (
      <p className="text-muted-foreground animate-pulse">{tc('loading')}</p>
    )
  }

  if (characterLoad === 'missing' || !character) {
    return (
      <div className="mx-auto max-w-lg">
        <Card>
          <CardHeader>
            <CardTitle>{t('notFoundTitle')}</CardTitle>
            <CardDescription>
              {t('notFoundDescription')}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="outline">
              <Link href="/account">{t('backToCharacters')}</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  if (editGate === 'loading' || sessionPending) {
    return (
      <p className="text-muted-foreground animate-pulse">{tc('loading')}</p>
    )
  }

  if (editGate === 'need_auth') {
    return (
      <div className="mx-auto max-w-lg">
        <Card>
          <CardHeader>
            <CardTitle>{t('signInToEditTitle')}</CardTitle>
            <CardDescription>
              {t('signInToEditDescription', { name: character.name })}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Button asChild>
              <Link
                href={`/login?next=${encodeURIComponent(accountCharacterEditPath(character.id))}`}
              >
                {tc('signIn')}
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href={publicCharacterPath(character.id)}>
                {t('viewPublicProfile')}
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  if (editGate === 'forbidden') {
    return (
      <div className="mx-auto max-w-lg">
        <Card>
          <CardHeader>
            <CardTitle>{t('notOwnerTitle')}</CardTitle>
            <CardDescription>
              {t('notOwnerDescription', { name: character.name })}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild>
              <Link href={publicCharacterPath(character.id)}>
                {t('openPublicProfile')}
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-screen-2xl space-y-10">
      <PageHeader
        title={character.name}
        description={t('headerDescription', {
          world: character.world ?? '—',
          level: character.level ?? '—',
        })}
      >
        <Button asChild variant="outline">
          <Link href={publicCharacterPath(character.id)}>{t('publicPage')}</Link>
        </Button>
      </PageHeader>

      {token ? (
        <Card>
          <CardHeader>
            <CardTitle>{t('verifyTitle')}</CardTitle>
            <CardDescription>
              {t('verifyDescription')}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Card>
              <CardContent className="p-0">
                <code className="block px-4 py-3 text-sm font-sans tracking-wide break-all">
                  {token}
                </code>
              </CardContent>
            </Card>
            <Button onClick={() => void verify()}>{t('verifyNow')}</Button>
          </CardContent>
        </Card>
      ) : null}

      {canEditCompendium ? (
        !compendiumLoaded ? (
          <p className="text-muted-foreground animate-pulse">{t('loadingCompendium')}</p>
        ) : (
          <>
            <Card>
              <CardHeader>
                <CardTitle>{t('achievementsTitle')}</CardTitle>
                <CardDescription>
                  {t('achievementsDescription', {
                    exampleChar: t('achievementsDescriptionExample'),
                  })}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <AchievementPasteEditor
                  value={paste}
                  onChange={setPaste}
                  rows={14}
                  placeholder={t('pastePlaceholder')}
                />
                {achievementPickItems.length > 0 ? (
                  <BazaarCatalogMultiSelect
                    id="edit-achievement-pick"
                    label={t('pickAchievements')}
                    value={selectedAchievementSlugs}
                    onChange={(next) =>
                      setSelectedAchievementSlugs([...next].sort((a, b) => a.localeCompare(b)))
                    }
                    items={achievementPickItems}
                    defaultExpanded
                  />
                ) : null}
                <p className="text-xs text-muted-foreground">
                  {t('achievementsSelectedLine', {
                    selected: selectedAchievementSlugs.length,
                    saved: savedAchievementSlugs.length,
                  })}
                </p>
              </CardContent>
              {achievementInputDirty ? (
                <CardFooter className="justify-end">
                  <Button type="button" onClick={() => void saveAchievementInput()}>
                    {t('saveAchievements')}
                  </Button>
                </CardFooter>
              ) : null}
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>{t('bestiaryTitle')}</CardTitle>
                <CardDescription>
                  {t('bestiaryDescription')}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <BestiaryInputEditor
                  value={inputBestiary}
                  onChange={setInputBestiary}
                  items={bestiaryPickItems}
                />
              </CardContent>
              {bestiaryInputDirty ? (
                <CardFooter className="justify-end">
                  <Button type="button" onClick={() => void saveBestiaryInput()}>
                    {t('saveBestiary')}
                  </Button>
                </CardFooter>
              ) : null}
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>{t('bosstiaryTitle')}</CardTitle>
                <CardDescription>
                  {t('bosstiaryDescription')}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <BosstiaryInputEditor
                  value={inputBosstiary}
                  onChange={setInputBosstiary}
                  items={bosstiaryPickItems}
                />
              </CardContent>
              {bosstiaryInputDirty ? (
                <CardFooter className="justify-end">
                  <Button type="button" onClick={() => void saveBosstiaryInput()}>
                    {t('saveBosstiary')}
                  </Button>
                </CardFooter>
              ) : null}
            </Card>
          </>
        )
      ) : null}

      <OutfitEditor
        outfitIndex={outfitIndex}
        setOutfitIndex={setOutfitIndex}
        gender={gender}
        setGender={setGender}
        addons={addons}
        setAddons={setAddons}
        outfitColors={outfitColors}
        setOutfitColorSlot={setOutfitColorSlot}
        mountId={mountId}
        setMountId={setMountId}
        lookTypeId={lookTypeId}
        outfitCodePaste={outfitCodePaste}
        setOutfitCodePaste={setOutfitCodePaste}
        onApplyPaste={() => applyOutfitFromClientCode()}
        onNotify={(m) => setMsg(m)}
        footer={
          outfitDirty ? (
            <CardFooter className="justify-end">
              <Button type="button" onClick={() => void saveOutfit()}>
                {t('saveOutfit')}
              </Button>
            </CardFooter>
          ) : null
        }
      />

      {msg ? (
        <Card>
          <CardContent className="px-4 py-3 text-sm">
            {msg}
          </CardContent>
        </Card>
      ) : null}
    </div>
  )
}
