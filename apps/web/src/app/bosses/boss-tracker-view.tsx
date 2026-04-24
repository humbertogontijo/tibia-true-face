'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Image from 'next/image'
import { useTranslations } from 'next-intl'
import {
  type BossChances,
  type BossListOption,
  type BossStats,
  filterRecentlyAppearedBosses,
  listBosses,
} from '@tibiagram/shared'
import { useRouter } from '@/i18n/navigation'
import { api } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import { Pin, RefreshCw } from 'lucide-react'

const PIN_KEY = 'tibiagram:bosses:pinned'

const BOSS_GIF = (name: string) =>
  `https://assets.service-exevopan.com/public/sprites/bosses/${encodeURIComponent(
    name,
  )}.gif`

function formatChance(n: number | undefined): string {
  if (n == null) return '—'
  if (n >= 0 && n <= 1) {
    return `${(Math.round(n * 10_000) / 100).toFixed(1)}%`
  }
  return String(n)
}

function loadPinned(): Set<string> {
  if (typeof window === 'undefined') return new Set()
  try {
    const r = localStorage.getItem(PIN_KEY)
    if (!r) return new Set()
    const a = JSON.parse(r) as unknown
    if (!Array.isArray(a)) return new Set()
    return new Set(a.filter((x) => typeof x === 'string') as string[])
  } catch {
    return new Set()
  }
}

function savePinned(s: Set<string>) {
  localStorage.setItem(PIN_KEY, JSON.stringify([...s]))
}

const LIST_OPTIONS: BossListOption[] = [
  'chance',
  'recent',
  'name',
  'POI',
  'vampires',
  'archdemons',
  'rook',
  'pinned',
]

type Props = {
  world: string
  initialChances: BossChances
  worlds: string[]
}

export function BossTrackerView({ world, initialChances, worlds }: Props) {
  const t = useTranslations('bossTracker')
  const router = useRouter()
  const [listOption, setListOption] = useState<BossListOption>('chance')
  const [pinned, setPinned] = useState<Set<string>>(() => new Set())
  const [chances, setChances] = useState<BossChances>(initialChances)
  const [refreshing, setRefreshing] = useState(false)

  useEffect(() => {
    setPinned(loadPinned())
  }, [])

  useEffect(() => {
    setChances(initialChances)
  }, [initialChances])

  const hoursSinceUpdate = useMemo(() => {
    const h = Math.round(
      (Date.now() - chances.lastUpdated) / 3_600_000,
    )
    return h
  }, [chances.lastUpdated])

  const onWorldChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const w = e.target.value
    if (w) {
      router.push(`/bosses/${encodeURIComponent(w)}`)
    }
  }

  const togglePin = useCallback(
    (name: string) => {
      setPinned((prev) => {
        const next = new Set(prev)
        if (next.has(name)) {
          next.delete(name)
        } else {
          next.add(name)
        }
        savePinned(next)
        return next
      })
    },
    [],
  )

  const displayed = useMemo(
    () => listBosses(chances.bosses, listOption, pinned),
    [chances.bosses, listOption, pinned],
  )

  const recent = useMemo(
    () => filterRecentlyAppearedBosses(chances.bosses, Date.now()),
    [chances.bosses],
  )

  const onRefresh = async () => {
    setRefreshing(true)
    const path = `/boss-chances/${encodeURIComponent(world)}`
    const { data, error } = await api<BossChances>(path)
    setRefreshing(false)
    if (data) {
      setChances(data)
    } else {
      console.error(error)
    }
  }

  return (
    <div className="space-y-8 px-3 py-6 sm:px-5">
      <div className="space-y-2">
        <h1 className="font-mono text-xl font-bold uppercase tracking-wide sm:text-2xl">
          {t('title')}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t('server')}: <strong className="text-foreground">{chances.server}</strong>{' '}
          · {t('updated', { hours: hoursSinceUpdate })}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-xs font-bold uppercase text-muted-foreground" htmlFor="world">
            {t('worldLabel')}
          </label>
          <select
            id="world"
            className="rounded-sm border-2 border-border bg-background px-2 py-1.5 text-sm font-bold"
            value={world}
            onChange={onWorldChange}
          >
            {worlds.map((w) => (
              <option key={w} value={w}>
                {w}
              </option>
            ))}
          </select>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="gap-1"
            onClick={() => {
              void onRefresh()
            }}
            disabled={refreshing}
          >
            <RefreshCw className={cn('h-3.5 w-3.5', refreshing && 'animate-spin')} />
            {t('refresh')}
          </Button>
        </div>
      </div>

      {chances.bosses.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-bold uppercase text-muted-foreground">
            {t('listBy')}
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {LIST_OPTIONS.map((opt) => (
              <Button
                key={opt}
                type="button"
                size="sm"
                variant={listOption === opt ? 'default' : 'outline'}
                className="h-7 text-xs"
                onClick={() => {
                  setListOption(opt)
                }}
              >
                {t(`listOptions.${opt}` as const)}
              </Button>
            ))}
          </div>
        </section>
      )}

      {chances.bosses.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            {t('emptyBosses')}
          </CardContent>
        </Card>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3">
          {displayed.map((b) => (
            <li key={b.name}>
              <BossCard
                boss={b}
                pinned={pinned.has(b.name)}
                onPin={() => {
                  togglePin(b.name)
                }}
              />
            </li>
          ))}
        </ul>
      )}

      {recent.length > 0 && chances.bosses.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-mono text-lg font-bold">{t('recentlyAppeared')}</h2>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
            {recent.map((r) => (
              <li
                key={r.name}
                className="flex items-center gap-2 rounded-sm border-2 border-border/80 bg-muted/20 px-2 py-1.5"
              >
                <Image
                  src={BOSS_GIF(r.name)}
                  alt=""
                  width={40}
                  height={40}
                  className="pixelated h-10 w-10 shrink-0 object-contain"
                  unoptimized
                />
                <span className="text-xs font-bold leading-tight">{r.name}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

function BossCard({
  boss,
  pinned,
  onPin,
}: {
  boss: BossStats
  pinned: boolean
  onPin: () => void
}) {
  const t = useTranslations('bossTracker')
  const { name, currentChance, expectedIn, lastAppearence, daysLeftForPossibleSpawns } = boss
  return (
    <Card size="sm">
      <CardHeader className="flex flex-row items-start justify-between gap-2 pb-0">
        <div className="flex min-w-0 items-start gap-2">
          <Image
            src={BOSS_GIF(name)}
            alt=""
            width={56}
            height={56}
            className="pixelated h-14 w-14 shrink-0 object-contain"
            unoptimized
          />
          <div className="min-w-0">
            <CardTitle className="text-base leading-tight">{name}</CardTitle>
            {lastAppearence != null && (
              <p className="text-[10px] text-muted-foreground sm:text-xs">
                {t('lastSeen', {
                  t: new Date(lastAppearence).toLocaleString(),
                })}
              </p>
            )}
          </div>
        </div>
        <Button
          type="button"
          size="icon"
          variant={pinned ? 'default' : 'ghost'}
          className="h-8 w-8 shrink-0"
          onClick={onPin}
          aria-label={pinned ? t('unpin') : t('pin')}
        >
          <Pin className="h-4 w-4" />
        </Button>
      </CardHeader>
      <CardContent className="space-y-1 text-sm">
        <p>
          {t('chance')}{' '}
          <span className="font-bold text-primary">
            {formatChance(currentChance)}
          </span>
        </p>
        {expectedIn != null && (
          <p className="text-muted-foreground">
            {t('expectedIn', { d: String(expectedIn) })}
          </p>
        )}
        {daysLeftForPossibleSpawns && daysLeftForPossibleSpawns.length > 0 && (
          <p className="text-xs text-muted-foreground">
            {t('spawns', {
              s: daysLeftForPossibleSpawns.map((d) => String(d)).join(', '),
            })}
          </p>
        )}
      </CardContent>
    </Card>
  )
}
