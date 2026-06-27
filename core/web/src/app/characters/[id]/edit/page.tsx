'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { BestiaryProgress, BosstiaryProgress, CharacterOutfit } from '@tibia-true-face/shared'
import {
  normalizeBestiaryEntrySlug,
  normalizeBosstiaryEntrySlug,
} from '@tibia-true-face/shared'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { RefreshCw } from 'lucide-react'
import {
  filterValidAchievementIds,
  resolveAchievementCatalogEntryById,
} from '@tibia-true-face/shared/catalog/achievementCatalogLookup'
import { authClient } from '@/lib/auth-client'
import { api } from '@/lib/api'
import { AchievementPasteEditor } from '@/components/achievement-paste-editor'
import { BazaarCatalogMultiSelect } from '@/components/bazaar-catalog-multi-select'
import { useTibiaWikiCatalog } from '@/components/tibia-wiki-catalog-provider'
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
import { compareOrdinal } from '@/lib/ordinalStringCompare'
import { accountCharacterEditPath, publicCharacterPath } from '@/lib/routes'
import { previewAchievementPaste } from './achievement-paste-actions'

function sameSortedIds(a: string[], b: string[]) {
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
  const tComp = useTranslations('compendiumInput')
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
  const [selectedAchievementIds, setSelectedAchievementIds] = useState<string[]>([])
  const [savedAchievementIds, setSavedAchievementIds] = useState<string[]>([])
  const [achievementPickItems, setAchievementPickItems] = useState<CatalogPickItem[]>([])
  const [bestiaryPickItems, setBestiaryPickItems] = useState<CatalogPickItem[]>([])
  const [bosstiaryPickItems, setBosstiaryPickItems] = useState<CatalogPickItem[]>([])
  const [inputBestiary, setInputBestiary] = useState<BestiaryProgress>({ entries: [] })
  const [savedBestiary, setSavedBestiary] = useState<BestiaryProgress>({ entries: [] })
  const [inputBosstiary, setInputBosstiary] = useState<BosstiaryProgress>({ entries: [] })
  const [savedBosstiary, setSavedBosstiary] = useState<BosstiaryProgress>({ entries: [] })
  const [compendiumAuctionLockLists, setCompendiumAuctionLockLists] = useState<{
    achievements: string[]
    bestiary: string[]
    bosstiary: string[]
  }>({ achievements: [], bestiary: [], bosstiary: [] })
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
  const [tibiaDataAchievementPoints, setTibiaDataAchievementPoints] = useState<number | null>(
    null,
  )
  const [tibiaDataRefreshing, setTibiaDataRefreshing] = useState(false)

  const wikiCatalog = useTibiaWikiCatalog()
  const lockedAchievementIds = useMemo(
    () => new Set(compendiumAuctionLockLists.achievements),
    [compendiumAuctionLockLists.achievements],
  )
  const lockedBestiarySlugs = useMemo(
    () => new Set(compendiumAuctionLockLists.bestiary),
    [compendiumAuctionLockLists.bestiary],
  )
  const lockedBosstiarySlugs = useMemo(
    () => new Set(compendiumAuctionLockLists.bosstiary),
    [compendiumAuctionLockLists.bosstiary],
  )

  const auctionAchievementLockKey = useMemo(
    () =>
      [...compendiumAuctionLockLists.achievements].sort((a, b) => a.localeCompare(b)).join('\0'),
    [compendiumAuctionLockLists.achievements],
  )

  const selectedAchievementsWikiPoints = useMemo(() => {
    if (!wikiCatalog) return 0
    let sum = 0
    for (const id of selectedAchievementIds) {
      const entry = resolveAchievementCatalogEntryById(wikiCatalog, id)
      sum += entry?.points ?? 0
    }
    return sum
  }, [wikiCatalog, selectedAchievementIds])

  const achievementCatalogItems = useMemo((): CatalogPickItem[] => {
    const raw: CatalogPickItem[] =
      achievementPickItems.length > 0
        ? achievementPickItems
        : ([...(wikiCatalog?.achievements ?? [])]
            .map((a) => {
              const id = a.achievementId?.trim()
              return id ? { id, name: a.name } : null
            })
            .filter(Boolean) as CatalogPickItem[])
    return [...raw].sort((a, b) => compareOrdinal(a.name, b.name))
  }, [achievementPickItems, wikiCatalog])

  const bestiaryCatalogItems = useMemo((): CatalogPickItem[] => {
    const raw: CatalogPickItem[] =
      bestiaryPickItems.length > 0
        ? bestiaryPickItems
        : [...(wikiCatalog?.bestiary ?? [])].map((b) => ({
            id: b.slug,
            name: b.name,
          }))
    return [...raw].sort((a, b) => compareOrdinal(a.name, b.name))
  }, [bestiaryPickItems, wikiCatalog])

  const bosstiaryCatalogItems = useMemo((): CatalogPickItem[] => {
    const raw: CatalogPickItem[] =
      bosstiaryPickItems.length > 0
        ? bosstiaryPickItems
        : [...(wikiCatalog?.bosstiary ?? [])].map((b) => ({
            id: b.slug,
            name: b.name,
          }))
    return [...raw].sort((a, b) => compareOrdinal(a.name, b.name))
  }, [bosstiaryPickItems, wikiCatalog])

  const idPath = useMemo(
    () => (character ? encodeURIComponent(character.id) : ''),
    [character],
  )

  const applyCharacterToState = useCallback((ch: Character) => {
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
  }, [])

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

    void resolveCharacter()
    return () => {
      cancelled = true
    }
  }, [idSegment, router, applyCharacterToState])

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
      const auction = d.compendiumAuctionSlugs ?? {
        achievements: [],
        bestiary: [],
        bosstiary: [],
      }
      setCompendiumAuctionLockLists({
        achievements: auction.achievements,
        bestiary: auction.bestiary,
        bosstiary: auction.bosstiary,
      })
      const achMerged = [
        ...new Set([...auction.achievements, ...(d.inputAchievements ?? [])]),
      ]
        .filter(Boolean)
        .sort((a, b) => a.localeCompare(b))
      setSelectedAchievementIds(achMerged)
      setSavedAchievementIds(achMerged)
      const bi = d.bestiary ?? { entries: [] }
      const bo = d.bosstiary ?? { entries: [] }
      setInputBestiary(structuredClone(bi))
      setSavedBestiary(structuredClone(bi))
      setInputBosstiary(structuredClone(bo))
      setSavedBosstiary(structuredClone(bo))
      setTibiaDataAchievementPoints(d.tibiaDataAchievementPoints ?? null)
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
                .map((row: { achievementId?: string; name?: string }) => {
                  const id = row?.achievementId?.trim()
                  return id ? { id, name: row.name ?? id } : null
                })
                .filter(Boolean) as CatalogPickItem[])
            : [],
        )
        setBestiaryPickItems(
          Array.isArray(best)
            ? (best
                .map((row: { slug?: string; name?: string }) =>
                  row?.slug ? { id: row.slug, name: row.name ?? row.slug } : null,
                )
                .filter(Boolean) as CatalogPickItem[])
            : [],
        )
        setBosstiaryPickItems(
          Array.isArray(boss)
            ? (boss
                .map((row: { slug?: string; name?: string }) =>
                  row?.slug ? { id: row.slug, name: row.name ?? row.slug } : null,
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
          // parseTibiaAchievementPaste always returns an object; junk HTML (e.g. a lone <br>)
          // yields empty catalog + earned and must not wipe server-loaded or manually picked slugs.
          if (data.earnedIds.length === 0 && data.catalog.length === 0) return
          const fromPaste = filterValidAchievementIds(wikiCatalog, data.earnedIds)
          setSelectedAchievementIds((prev) => {
            const merged = new Set(fromPaste)
            for (const s of prev) merged.add(s)
            for (const s of compendiumAuctionLockLists.achievements) merged.add(s)
            return [...merged].sort((a, b) => a.localeCompare(b))
          })
        })
        .catch(() => {
          /* ignore */
        })
    }, 400)
    return () => {
      clearTimeout(timer)
      achievementParseGen.current += 1
    }
  }, [paste, auctionAchievementLockKey, wikiCatalog, compendiumAuctionLockLists.achievements])

  const achievementInputDirty = !sameSortedIds(
    selectedAchievementIds,
    savedAchievementIds,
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
    const inputAchievements = selectedAchievementIds.filter(
      (s) => !lockedAchievementIds.has(s),
    )
    const res = await api(`/characters/${idPath}/input`, {
      method: 'PATCH',
      body: JSON.stringify({
        inputAchievements,
      }),
    })
    if (res.error) setMsg(res.error)
    else {
      const next = [...selectedAchievementIds].sort((a, b) => a.localeCompare(b))
      setSavedAchievementIds(next)
      setMsg(t('achievementsSaved'))
    }
  }

  async function saveBestiaryInput() {
    if (!idPath) return
    setMsg(null)
    const inputBestiaryPayload: BestiaryProgress = {
      entries: inputBestiary.entries.filter(
        (e) => !lockedBestiarySlugs.has(normalizeBestiaryEntrySlug(e)),
      ),
    }
    const res = await api(`/characters/${idPath}/input`, {
      method: 'PATCH',
      body: JSON.stringify({ inputBestiary: inputBestiaryPayload }),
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
    const inputBosstiaryPayload: BosstiaryProgress = {
      entries: inputBosstiary.entries.filter(
        (e) => !lockedBosstiarySlugs.has(normalizeBosstiaryEntrySlug(e)),
      ),
    }
    const res = await api(`/characters/${idPath}/input`, {
      method: 'PATCH',
      body: JSON.stringify({ inputBosstiary: inputBosstiaryPayload }),
    })
    if (res.error) setMsg(res.error)
    else {
      setSavedBosstiary(structuredClone(inputBosstiary))
      setMsg(t('bosstiarySaved'))
    }
  }

  async function refreshFromTibiaData() {
    if (!idPath) return
    setMsg(null)
    setTibiaDataRefreshing(true)
    try {
      const res = await api(`/characters/${idPath}/tibia-data/refresh`, {
        method: 'POST',
      })
      if (res.error) {
        setMsg(
          res.error === 'tibia_data_not_found'
            ? t('refreshFromTibiaDataNotFound')
            : res.error === 'not_verified'
              ? t('refreshFromTibiaDataNotVerified')
              : t('refreshFromTibiaDataFailed'),
        )
        return
      }
      setMsg(t('refreshFromTibiaDataSuccess'))
      const [pubRes, chRes] = await Promise.all([
        api<PublicCharacter>(`/characters/${encodeURIComponent(idPath)}`),
        api<Character>(`/characters/${encodeURIComponent(idPath)}`),
      ])
      if (pubRes.data) {
        setTibiaDataAchievementPoints(pubRes.data.tibiaDataAchievementPoints ?? null)
      }
      if (chRes.data) {
        applyCharacterToState(chRes.data)
      }
    } finally {
      setTibiaDataRefreshing(false)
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
        <div className="flex flex-wrap gap-2">
          {canEditCompendium ? (
            <Button
              type="button"
              variant="outline"
              disabled={tibiaDataRefreshing}
              onClick={() => void refreshFromTibiaData()}
            >
              <RefreshCw
                className={`mr-2 h-4 w-4 ${tibiaDataRefreshing ? 'animate-spin' : ''}`}
              />
              {t('refreshFromTibiaData')}
            </Button>
          ) : null}
          <Button asChild variant="outline">
            <Link href={publicCharacterPath(character.id)}>{t('publicPage')}</Link>
          </Button>
        </div>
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
                <BazaarCatalogMultiSelect
                  id="edit-achievement-pick"
                  label={t('pickAchievements')}
                  searchPlaceholder={tComp('searchAchievements')}
                  value={selectedAchievementIds}
                  onChange={(next) => {
                    const merged = new Set(next)
                    for (const s of compendiumAuctionLockLists.achievements) merged.add(s)
                    setSelectedAchievementIds([...merged].sort((a, b) => a.localeCompare(b)))
                  }}
                  items={achievementCatalogItems}
                  lockedIds={lockedAchievementIds}
                />
                <div className="rounded-md border bg-muted/30 px-3 py-2 text-sm">
                  <p className="font-medium text-foreground">{t('achievementPointsHeading')}</p>
                  <p className="mt-1 font-mono tabular-nums text-foreground">
                    {t('achievementPointsRatio', {
                      wikiTotal: selectedAchievementsWikiPoints,
                      tibiaTotal:
                        tibiaDataAchievementPoints != null
                          ? String(tibiaDataAchievementPoints)
                          : t('achievementPointsTibiaMissing'),
                    })}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t('achievementPointsRatioHelp')}
                  </p>
                </div>
                <p className="text-xs text-muted-foreground">
                  {t('achievementsSelectedLine', {
                    selected: selectedAchievementIds.length,
                    saved: savedAchievementIds.length,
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
                  items={bestiaryCatalogItems}
                  lockedIds={lockedBestiarySlugs}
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
                  items={bosstiaryCatalogItems}
                  lockedIds={lockedBosstiarySlugs}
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
