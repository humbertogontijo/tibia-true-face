'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Image from 'next/image'
import { useLocale, useTranslations } from 'next-intl'
import {
  bossCheckSpriteNames,
  formatServerBootTime,
  listBossCheckOccurrences,
  listNextBossChecks,
  parseServerBootTime,
  questSeasonality,
  serverBootAnchorMs,
  type ServerBootTime,
} from '@tibia-true-face/shared'
import { useTibiaWikiCatalog } from '@/components/tibia-wiki-catalog-provider'
import { api } from '@/lib/api'
import { browserTimeZone } from '@/lib/browser-time-zone'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { ChevronDown, Volume2 } from 'lucide-react'
import {
  BOSS_CHECK_ALARM_REPEAT_OPTIONS,
  BOSS_CHECK_ALARM_SOUNDS,
  DEFAULT_BOSS_CHECK_ALARM_REPEATS,
  DEFAULT_BOSS_CHECK_ALARM_SOUND,
  DEFAULT_BOSS_CHECK_ALARM_VOLUME,
  loadBossCheckAlarmRepeats,
  loadBossCheckAlarmSound,
  loadBossCheckAlarmVolume,
  saveBossCheckAlarmRepeats,
  saveBossCheckAlarmSound,
  saveBossCheckAlarmVolume,
  type BossCheckAlarmRepeats,
  type BossCheckAlarmSound,
} from './boss-check-alarm'
import { startBossCheckAudioStream } from './boss-check-audio-stream'
import { previewBossCheckAlarm, useBossCheckAlarms } from './use-boss-check-alarms'
import { isSafariDesktop } from './boss-check-platform'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  BOSS_CHECK_NOW_BAR_LOOKBACK_MS,
  useBossCheckAlarmFingerprint,
} from './boss-check-alarm-fingerprint'
import {
  BossCheckWavePlayer,
  type BossCheckWavePeak,
} from './boss-check-wave-player'

const BOOT_TIME_KEY = 'tibiaTrueFace:bosses:serverBootTime'
const CHECK_WORLD_KEY = 'tibiaTrueFace:bosses:checkWorld'
const SOUND_BY_BOSS_KEY = 'tibiaTrueFace:bosses:checkSoundByBoss'
const LEGACY_SOUND_KEY = 'tibiaTrueFace:bosses:checkSound'
const MANUAL_WORLD = '__manual__'
const DEFAULT_BOOT: ServerBootTime = { hour: 10, minute: 0, second: 0 }
/** Upcoming mix window — playhead ("now") is pinned to the left edge. */
const PLAYER_VIEW_AHEAD_MS = 3 * 60 * 60_000

const BOSS_GIF = (name: string) =>
  `/sprites/bosses/${encodeURIComponent(name)}.gif`

const BOSS_SPRITE_CYCLE_MS = 1500

type MwcWorldBoot = {
  worldName: string
  bootDetectedAt: string | null
}

function BossCheckSprite({ names }: { names: readonly string[] }) {
  const [index, setIndex] = useState(0)

  useEffect(() => {
    if (names.length <= 1) return
    const id = window.setInterval(() => {
      setIndex((i) => (i + 1) % names.length)
    }, BOSS_SPRITE_CYCLE_MS)
    return () => {
      window.clearInterval(id)
    }
  }, [names])

  const name = names[index] ?? names[0] ?? ''
  if (!name) return null

  return (
    <Image
      key={name}
      src={BOSS_GIF(name)}
      alt=""
      width={40}
      height={40}
      className="pixelated h-10 w-10 shrink-0 object-contain"
      unoptimized
    />
  )
}

function loadBootTime(): ServerBootTime {
  if (typeof window === 'undefined') return DEFAULT_BOOT
  try {
    const raw = localStorage.getItem(BOOT_TIME_KEY)
    if (!raw) return DEFAULT_BOOT
    return parseServerBootTime(raw) ?? DEFAULT_BOOT
  } catch {
    return DEFAULT_BOOT
  }
}

function loadCheckWorld(): string {
  if (typeof window === 'undefined') return MANUAL_WORLD
  try {
    return localStorage.getItem(CHECK_WORLD_KEY)?.trim() || MANUAL_WORLD
  } catch {
    return MANUAL_WORLD
  }
}

function loadSoundByBoss(): Set<string> {
  if (typeof window === 'undefined') return new Set()
  try {
    const raw = localStorage.getItem(SOUND_BY_BOSS_KEY)
    if (raw) {
      const arr = JSON.parse(raw) as unknown
      if (Array.isArray(arr)) {
        return new Set(arr.filter((x) => typeof x === 'string') as string[])
      }
    }
    if (localStorage.getItem(LEGACY_SOUND_KEY) === '1') {
      return new Set([
        'mystic-jaguar',
        'hive',
        'mawhawk',
        'albino-dragon',
        'banelord',
      ])
    }
    return new Set()
  } catch {
    return new Set()
  }
}

function saveBootTime(t: ServerBootTime) {
  localStorage.setItem(BOOT_TIME_KEY, formatServerBootTime(t))
}

function saveCheckWorld(world: string) {
  localStorage.setItem(CHECK_WORLD_KEY, world)
}

function saveSoundByBoss(ids: Set<string>) {
  localStorage.setItem(SOUND_BY_BOSS_KEY, JSON.stringify([...ids]))
}

/** Convert an observed boot instant to the browser's local wall-clock. */
function serverBootTimeFromDetectedAt(iso: string): ServerBootTime | null {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  const parts = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(d)
  const read = (type: string) => Number(parts.find((p) => p.type === type)?.value)
  const hour = read('hour') % 24
  const minute = read('minute')
  const second = read('second')
  if (
    !Number.isFinite(hour) ||
    !Number.isFinite(minute) ||
    !Number.isFinite(second)
  ) {
    return null
  }
  return { hour, minute, second }
}

function formatDetectedBootLabel(iso: string, locale: string): string {
  try {
    return new Intl.DateTimeFormat(locale, {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(new Date(iso))
  } catch {
    return iso
  }
}

function formatCountdown(ms: number): string {
  const totalSec = Math.ceil(ms / 1000)
  const h = Math.floor(totalSec / 3600)
  const m = Math.floor((totalSec % 3600) / 60)
  const s = totalSec % 60
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  }
  return `${m}:${String(s).padStart(2, '0')}`
}

function formatCheckTime(ms: number, locale: string): string {
  return new Date(ms).toLocaleTimeString(locale, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

function formatAxisTime(ms: number, locale: string): string {
  return new Date(ms).toLocaleTimeString(locale, {
    hour: '2-digit',
    minute: '2-digit',
  })
}

function bootTimeInputValue(t: ServerBootTime): string {
  return formatServerBootTime(t)
}

function BossCheckUpcomingList({
  times,
  formatTime,
  expandLabel,
  collapseLabel,
}: {
  times: number[]
  formatTime: (ms: number) => string
  expandLabel: string
  collapseLabel: string
}) {
  const [open, setOpen] = useState(false)

  if (times.length === 0) return null

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <CollapsibleTrigger asChild>
        <button
          type="button"
          className="flex w-full items-center justify-between gap-2 rounded-md border border-border/60 bg-muted/20 px-2 py-1 text-left text-[11px] font-medium uppercase tracking-wide text-muted-foreground hover:bg-muted/40"
        >
          <span>{open ? collapseLabel : expandLabel}</span>
          <ChevronDown
            className={cn('h-3.5 w-3.5 shrink-0 transition-transform', open && 'rotate-180')}
          />
        </button>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <ul className="mt-1 max-h-28 space-y-0.5 overflow-y-auto font-mono text-xs tabular-nums">
          {times.map((atMs) => (
            <li key={atMs} className="text-muted-foreground">
              {formatTime(atMs)}
            </li>
          ))}
        </ul>
      </CollapsibleContent>
    </Collapsible>
  )
}

export function BossCheckTimers({ preferredWorld }: { preferredWorld?: string } = {}) {
  const locale = useLocale()
  const t = useTranslations('bossTracker')
  const catalog = useTibiaWikiCatalog()
  const [manualBoot, setManualBoot] = useState<ServerBootTime>(DEFAULT_BOOT)
  const [bootInput, setBootInput] = useState(() => bootTimeInputValue(DEFAULT_BOOT))
  const [selectedWorld, setSelectedWorld] = useState(MANUAL_WORLD)
  const [mwcWorlds, setMwcWorlds] = useState<MwcWorldBoot[]>([])
  const [soundByBoss, setSoundByBoss] = useState<Set<string>>(() => new Set())
  const [alarmSound, setAlarmSound] = useState<BossCheckAlarmSound>(DEFAULT_BOSS_CHECK_ALARM_SOUND)
  const [alarmVolume, setAlarmVolume] = useState(DEFAULT_BOSS_CHECK_ALARM_VOLUME)
  const [alarmRepeats, setAlarmRepeats] = useState<BossCheckAlarmRepeats>(DEFAULT_BOSS_CHECK_ALARM_REPEATS)
  /** Master play/stop for scheduled alarm audio (re-syncs to wall clock on play). */
  const [audioPlaying, setAudioPlaying] = useState(true)
  const [now, setNow] = useState(() => Date.now())
  const [seasonalityMinute, setSeasonalityMinute] = useState(() =>
    Math.floor(Date.now() / 60_000),
  )

  useEffect(() => {
    const boot = loadBootTime()
    setManualBoot(boot)
    setBootInput(bootTimeInputValue(boot))
    setSelectedWorld(loadCheckWorld())
    setSoundByBoss(loadSoundByBoss())
    setAlarmSound(loadBossCheckAlarmSound())
    setAlarmVolume(loadBossCheckAlarmVolume())
    setAlarmRepeats(loadBossCheckAlarmRepeats())
  }, [])

  useEffect(() => {
    let cancelled = false
    void api<{ worlds: MwcWorldBoot[] }>('/mini-world-changes').then((res) => {
      if (cancelled || !res.data?.worlds) return
      const worlds = [...res.data.worlds]
        .map((w) => ({
          worldName: w.worldName,
          bootDetectedAt: w.bootDetectedAt,
        }))
        .sort((a, b) => a.worldName.localeCompare(b.worldName))
      setMwcWorlds(worlds)
    })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const preferred = preferredWorld?.trim()
    if (!preferred) return
    setSelectedWorld(preferred)
    saveCheckWorld(preferred)
  }, [preferredWorld])

  useEffect(() => {
    const tick = () => {
      const ts = Date.now()
      setNow(ts)
      const minute = Math.floor(ts / 60_000)
      setSeasonalityMinute((prev) => (prev === minute ? prev : minute))
    }
    const id = window.setInterval(tick, 1000)
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        tick()
      }
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', tick)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', tick)
    }
  }, [])

  const worldOptions = useMemo(() => {
    const names = new Set(mwcWorlds.map((w) => w.worldName))
    const preferred = preferredWorld?.trim()
    if (preferred) names.add(preferred)
    const saved = selectedWorld !== MANUAL_WORLD ? selectedWorld : null
    if (saved) names.add(saved)
    return [...names].sort((a, b) => a.localeCompare(b))
  }, [mwcWorlds, preferredWorld, selectedWorld])

  const selectedBootIso = useMemo(() => {
    if (selectedWorld === MANUAL_WORLD) return null
    const key = selectedWorld.toLowerCase()
    return (
      mwcWorlds.find((w) => w.worldName.toLowerCase() === key)?.bootDetectedAt ?? null
    )
  }, [mwcWorlds, selectedWorld])

  const detectedBoot = useMemo(
    () => (selectedBootIso ? serverBootTimeFromDetectedAt(selectedBootIso) : null),
    [selectedBootIso],
  )

  const bootTime = detectedBoot ?? manualBoot
  const needsManualBoot = detectedBoot == null

  const activeQuestSlugKey = useMemo(() => {
    const slugs: string[] = []
    if (!catalog?.quests) return ''
    const nowDate = new Date(seasonalityMinute * 60_000)
    for (const q of catalog.quests) {
      if (questSeasonality(q, nowDate).activeNow) {
        slugs.push(q.slug)
      }
    }
    return slugs.sort().join(',')
  }, [catalog?.quests, seasonalityMinute])

  const activeQuestSlugs = useMemo(
    () => new Set(activeQuestSlugKey ? activeQuestSlugKey.split(',') : []),
    [activeQuestSlugKey],
  )

  const checks = useMemo(
    () =>
      listNextBossChecks(bootTime, {
        now: new Date(now),
        activeQuestSlugs,
        timeZone: browserTimeZone(),
      }),
    [bootTime, now, activeQuestSlugs],
  )

  /** Recompute schedule geometry at most once per minute (not every tick). */
  const scheduleMinute = Math.floor(now / 60_000)
  const soundByBossKey = useMemo(
    () => [...soundByBoss].sort().join(','),
    [soundByBoss],
  )

  const { fingerprint: alarmFingerprint, durationMs: alarmDurationMs } =
    useBossCheckAlarmFingerprint(alarmSound, alarmVolume, alarmRepeats)

  const scheduleWave = useMemo(() => {
    const at = new Date(scheduleMinute * 60_000)
    const timeZone = browserTimeZone()
    const anchor = serverBootAnchorMs(bootTime, at, timeZone)
    const listed = listNextBossChecks(bootTime, {
      now: at,
      activeQuestSlugs,
      timeZone,
    })
    const horizon = listed[0]?.horizonMs
    const enabledIds = new Set(
      soundByBossKey ? soundByBossKey.split(',') : [],
    )
    if (horizon == null) {
      return {
        bootAnchorMs: anchor,
        horizonMs: null as number | null,
        peaks: [] as BossCheckWavePeak[],
        enabledNames: [] as string[],
      }
    }
    const peaks: BossCheckWavePeak[] = []
    const enabledNames: string[] = []
    for (const check of listed) {
      if (!enabledIds.has(check.def.id)) continue
      enabledNames.push(check.def.name)
      const firstCheckMs = anchor + check.def.startOffsetMinutes * 60_000
      const times = listBossCheckOccurrences(
        anchor,
        check.def,
        firstCheckMs,
        horizon,
      )
      for (const atMs of times) {
        peaks.push({ atMs, label: check.def.name })
      }
    }
    peaks.sort((a, b) => a.atMs - b.atMs)
    return {
      bootAnchorMs: anchor,
      horizonMs: horizon,
      peaks,
      enabledNames,
    }
  }, [activeQuestSlugs, bootTime, scheduleMinute, soundByBossKey])

  const horizonMs = scheduleWave.horizonMs
  const schedulePeaks = scheduleWave.peaks
  const enabledScheduleNames = scheduleWave.enabledNames

  const playerWindowStartMs = now
  const playerWindowEndMs = Math.min(
    horizonMs ?? now + PLAYER_VIEW_AHEAD_MS,
    now + PLAYER_VIEW_AHEAD_MS,
  )

  const visibleSchedulePeaks = useMemo(() => {
    // Future peaks in-window, plus last-59s peaks that only light bar 0.
    return schedulePeaks.filter(
      (p) =>
        p.atMs <= playerWindowEndMs &&
        p.atMs >= playerWindowStartMs - BOSS_CHECK_NOW_BAR_LOOKBACK_MS,
    )
  }, [playerWindowEndMs, playerWindowStartMs, schedulePeaks])

  const horizonLabel = useMemo(() => {
    if (horizonMs == null) return ''
    return new Intl.DateTimeFormat(locale, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date(horizonMs))
  }, [horizonMs, locale])

  useBossCheckAlarms({
    bootTime,
    soundByBoss,
    activeQuestSlugs,
    alarmSound,
    alarmVolume,
    alarmRepeats,
    audioEnabled: audioPlaying,
  })

  const toggleBossSound = useCallback((bossId: string, enabled: boolean) => {
    if (enabled) {
      setAudioPlaying(true)
      startBossCheckAudioStream()
    }
    setSoundByBoss((prev) => {
      const next = new Set(prev)
      if (enabled) {
        next.add(bossId)
      } else {
        next.delete(bossId)
      }
      saveSoundByBoss(next)
      return next
    })
  }, [])

  const onAudioPlayingChange = useCallback((playing: boolean) => {
    setAudioPlaying(playing)
    if (playing) {
      startBossCheckAudioStream()
    }
  }, [])

  const onWorldChange = useCallback((value: string | null) => {
    if (!value) return
    setSelectedWorld(value)
    saveCheckWorld(value)
  }, [])

  const onBootInputChange = useCallback((raw: string) => {
    setBootInput(raw)
    const parsed = parseServerBootTime(raw)
    if (!parsed) return
    setManualBoot(parsed)
    saveBootTime(parsed)
  }, [])

  const onBootInputBlur = useCallback(() => {
    const parsed = parseServerBootTime(bootInput) ?? manualBoot
    const normalized = formatServerBootTime(parsed)
    setBootInput(normalized)
    setManualBoot(parsed)
    saveBootTime(parsed)
  }, [bootInput, manualBoot])

  const previewAlarm = useCallback(() => {
    previewBossCheckAlarm(alarmSound, alarmVolume, alarmRepeats)
  }, [alarmSound, alarmVolume, alarmRepeats])

  const banelordInactive =
    !activeQuestSlugs.has('bewitched') &&
    catalog?.quests.some((q) => q.slug === 'bewitched')

  const showSafariAutoplayHint = isSafariDesktop() && soundByBoss.size > 0

  const showAudioStreamHint = soundByBoss.size > 0

  return (
    <section
      className="space-y-3"
      onPointerDown={() => {
        if (soundByBoss.size > 0) startBossCheckAudioStream()
      }}
    >
      <div className="space-y-1">
        <h2 className="font-mono text-lg">{t('checkTimersTitle')}</h2>
        <p className="text-sm text-muted-foreground">{t('checkTimersDescription')}</p>
        {horizonLabel ? (
          <p className="text-xs text-muted-foreground" suppressHydrationWarning>
            {t('checkHorizonHint', { t: horizonLabel })}
          </p>
        ) : null}
      </div>

      <Card>
        <CardContent className="grid gap-6 pt-4 xl:grid-cols-[minmax(14rem,20rem)_minmax(0,1fr)] xl:items-start">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1">
            <Field orientation="vertical" className="gap-1.5">
              <FieldLabel htmlFor="check-world" className="text-xs">
                {t('checkWorldLabel')}
              </FieldLabel>
              <Select value={selectedWorld} onValueChange={onWorldChange}>
                <SelectTrigger id="check-world" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={MANUAL_WORLD}>{t('checkWorldManual')}</SelectItem>
                  {worldOptions.map((w) => (
                    <SelectItem key={w} value={w}>
                      {w}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {selectedWorld !== MANUAL_WORLD ? (
                <FieldDescription className="text-[11px]">
                  {selectedBootIso && detectedBoot
                    ? t('checkWorldBootDetected', {
                        t: formatDetectedBootLabel(selectedBootIso, locale),
                      })
                    : t('checkWorldBootMissing')}
                </FieldDescription>
              ) : null}
            </Field>

            {needsManualBoot ? (
              <Field orientation="vertical" className="gap-1.5">
                <FieldLabel htmlFor="server-boot-time" className="text-xs">
                  {t('serverBootTimeLabel')}
                </FieldLabel>
                <Input
                  id="server-boot-time"
                  type="time"
                  step={1}
                  value={bootInput}
                  onFocus={() => {
                    if (soundByBoss.size > 0) startBossCheckAudioStream()
                  }}
                  onChange={(e) => {
                    onBootInputChange(e.target.value)
                  }}
                  onBlur={onBootInputBlur}
                  className="font-mono"
                />
                <FieldDescription className="text-[11px]">
                  {t('serverBootTimeHint')}
                </FieldDescription>
              </Field>
            ) : null}
          </div>

          <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="flex min-w-0 flex-col gap-1.5">
              <FieldLabel htmlFor="check-alarm-sound" className="h-4 shrink-0 text-xs leading-4">
                {t('checkAlarmSoundLabel')}
              </FieldLabel>
              <Select
                value={alarmSound}
                onValueChange={(value) => {
                  if (!value) return
                  const sound = value as BossCheckAlarmSound
                  setAlarmSound(sound)
                  saveBossCheckAlarmSound(sound)
                }}
              >
                <SelectTrigger id="check-alarm-sound" className="h-9 w-full min-w-0">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper" className="w-[var(--radix-select-trigger-width)]">
                  {BOSS_CHECK_ALARM_SOUNDS.map((sound) => (
                    <SelectItem key={sound} value={sound}>
                      {t(`checkAlarmSounds.${sound}` as const)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex min-w-0 flex-col gap-1.5">
              <FieldLabel htmlFor="check-alarm-volume" className="h-4 shrink-0 text-xs leading-4">
                <span className="tabular-nums whitespace-nowrap">
                  {t('checkAlarmVolumeLabel', { n: alarmVolume })}
                </span>
              </FieldLabel>
              <div className="flex h-9 shrink-0 items-center">
                <input
                  id="check-alarm-volume"
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={alarmVolume}
                  onChange={(e) => {
                    const volume = Number(e.target.value)
                    setAlarmVolume(volume)
                    saveBossCheckAlarmVolume(volume)
                  }}
                  className="h-2 w-full min-w-0 cursor-pointer accent-primary"
                />
              </div>
            </div>

            <div className="flex min-w-0 flex-col gap-1.5">
              <FieldLabel htmlFor="check-alarm-repeats" className="h-4 shrink-0 text-xs leading-4">
                {t('checkAlarmRepeatsLabel')}
              </FieldLabel>
              <Select
                value={String(alarmRepeats)}
                onValueChange={(value) => {
                  if (!value) return
                  const repeats = Number(value) as BossCheckAlarmRepeats
                  setAlarmRepeats(repeats)
                  saveBossCheckAlarmRepeats(repeats)
                }}
              >
                <SelectTrigger id="check-alarm-repeats" className="h-9 w-full min-w-0">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper" className="w-[var(--radix-select-trigger-width)]">
                  {BOSS_CHECK_ALARM_REPEAT_OPTIONS.map((n) => (
                    <SelectItem key={n} value={String(n)}>
                      {t('checkAlarmRepeatsOption', { n })}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex min-w-0 flex-col gap-1.5">
              <div className="h-4 shrink-0" aria-hidden />
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-9 w-full min-w-0 sm:w-auto"
                onClick={previewAlarm}
              >
                {t('checkAlarmPreview')}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {showSafariAutoplayHint ? (
        <p className="text-xs text-muted-foreground">{t('checkSafariAutoplayHint')}</p>
      ) : null}

      {showAudioStreamHint ? (
        <p className="text-xs text-muted-foreground">{t('checkAudioStreamHint')}</p>
      ) : null}

      {horizonMs != null ? (
        <Card className="gap-2 py-3">
          <CardHeader className="space-y-1 pb-0">
            <CardTitle className="text-sm">{t('checkPlayerOverviewTitle')}</CardTitle>
            <p className="text-xs text-muted-foreground">{t('checkPlayerOverviewHint')}</p>
            {enabledScheduleNames.length > 0 ? (
              <p className="pt-1 text-[11px] text-muted-foreground">
                {t('checkPlayerMix', { bosses: enabledScheduleNames.join(' · ') })}
              </p>
            ) : (
              <p className="pt-1 text-[11px] text-muted-foreground">
                {t('checkPlayerEmptySelection')}
              </p>
            )}
          </CardHeader>
          <CardContent className="pt-0">
            <BossCheckWavePlayer
              peaks={visibleSchedulePeaks}
              windowStartMs={playerWindowStartMs}
              windowEndMs={playerWindowEndMs}
              peaksLabel={t('checkPlayerPeaks')}
              fingerprint={alarmFingerprint}
              alarmDurationMs={alarmDurationMs}
              formatTime={(ms) => formatAxisTime(ms, locale)}
              playing={audioPlaying && soundByBoss.size > 0}
              onPlayingChange={onAudioPlayingChange}
              playLabel={t('checkPlayerPlay')}
              stopLabel={t('checkPlayerStop')}
            />
          </CardContent>
        </Card>
      ) : null}

      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {checks.map((check) => {
          const laterChecks = check.upcomingAtMs.slice(1)
          const soundOn = soundByBoss.has(check.def.id)

          return (
            <li key={check.def.id}>
              <Card className="gap-2 py-2.5 sm:py-3">
                <CardHeader className="flex flex-row items-start gap-2 space-y-0 pb-0">
                  <BossCheckSprite names={bossCheckSpriteNames(check.def)} />
                  <div className="min-w-0 flex-1">
                    <CardTitle className="text-sm leading-tight">{check.def.name}</CardTitle>
                    <p className="font-mono text-[11px] text-muted-foreground">
                      {t('checkEvery', { min: check.def.intervalMinutes })}
                    </p>
                  </div>
                  <label
                    className="flex shrink-0 cursor-pointer items-center gap-1.5"
                    title={t('checkSoundBossLabel', { boss: check.def.name })}
                  >
                    <Checkbox
                      checked={soundOn}
                      onCheckedChange={(v) => {
                        toggleBossSound(check.def.id, v === true)
                      }}
                      aria-label={t('checkSoundBossLabel', { boss: check.def.name })}
                    />
                    <Volume2
                      className={cn(
                        'h-4 w-4',
                        soundOn ? 'text-primary' : 'text-muted-foreground',
                      )}
                    />
                  </label>
                </CardHeader>
                <CardContent className="space-y-2 pt-0">
                  <div className="rounded-md border border-border/60 bg-muted/30 px-2 py-1.5">
                    <p className="font-mono text-lg tabular-nums" suppressHydrationWarning>
                      {formatCountdown(check.msUntil)}
                    </p>
                    <p className="text-xs text-muted-foreground" suppressHydrationWarning>
                      {t('checkAt', { t: formatCheckTime(check.nextAtMs, locale) })}
                    </p>
                  </div>

                  {laterChecks.length > 0 ? (
                    <BossCheckUpcomingList
                      times={laterChecks}
                      formatTime={(ms) => formatCheckTime(ms, locale)}
                      expandLabel={t('checkUpcomingExpand', { count: laterChecks.length })}
                      collapseLabel={t('checkUpcomingCollapse')}
                    />
                  ) : null}
                </CardContent>
              </Card>
            </li>
          )
        })}
      </ul>

      {banelordInactive ? (
        <p className="text-xs text-muted-foreground">{t('banelordInactive')}</p>
      ) : null}
    </section>
  )
}
