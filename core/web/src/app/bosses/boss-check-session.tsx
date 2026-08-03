'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type { ServerBootTime } from '@tibia-true-face/shared'
import {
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
import { loadSoundByBoss, saveSoundByBoss } from './boss-check-prefs'
import { useBossCheckAlarms } from './use-boss-check-alarms'
import { useActiveQuestSlugs } from './use-active-quest-slugs'
import {
  DEFAULT_SERVER_BOOT,
  loadManualServerBoot,
} from '@/app/worlds/server-boot'

export type BossCheckSessionValue = {
  bootTime: ServerBootTime
  setBootTime: (time: ServerBootTime) => void
  soundByBoss: ReadonlySet<string>
  setBossSoundEnabled: (bossId: string, enabled: boolean) => void
  alarmSound: BossCheckAlarmSound
  setAlarmSound: (sound: BossCheckAlarmSound) => void
  alarmVolume: number
  setAlarmVolume: (volume: number) => void
  alarmRepeats: BossCheckAlarmRepeats
  setAlarmRepeats: (repeats: BossCheckAlarmRepeats) => void
  /** Scheduled alarm audio is armed (survives SPA navigation). */
  audioPlaying: boolean
  setAudioPlaying: (playing: boolean) => void
  activeQuestSlugs: ReadonlySet<string>
  hydrated: boolean
}

const BossCheckSessionContext = createContext<BossCheckSessionValue | null>(
  null,
)

export function BossCheckSessionProvider({ children }: { children: ReactNode }) {
  const [hydrated, setHydrated] = useState(false)
  const [bootTime, setBootTimeState] = useState<ServerBootTime>(DEFAULT_SERVER_BOOT)
  const [soundByBoss, setSoundByBoss] = useState<Set<string>>(() => new Set())
  const [alarmSound, setAlarmSoundState] =
    useState<BossCheckAlarmSound>(DEFAULT_BOSS_CHECK_ALARM_SOUND)
  const [alarmVolume, setAlarmVolumeState] = useState(DEFAULT_BOSS_CHECK_ALARM_VOLUME)
  const [alarmRepeats, setAlarmRepeatsState] =
    useState<BossCheckAlarmRepeats>(DEFAULT_BOSS_CHECK_ALARM_REPEATS)
  const [audioPlaying, setAudioPlayingState] = useState(false)
  const activeQuestSlugs = useActiveQuestSlugs()

  useEffect(() => {
    setBootTimeState(loadManualServerBoot())
    setSoundByBoss(loadSoundByBoss())
    setAlarmSoundState(loadBossCheckAlarmSound())
    setAlarmVolumeState(loadBossCheckAlarmVolume())
    setAlarmRepeatsState(loadBossCheckAlarmRepeats())
    setHydrated(true)
  }, [])

  const setBootTime = useCallback((time: ServerBootTime) => {
    setBootTimeState(time)
  }, [])

  const setBossSoundEnabled = useCallback((bossId: string, enabled: boolean) => {
    setSoundByBoss((prev) => {
      const next = new Set(prev)
      if (enabled) next.add(bossId)
      else next.delete(bossId)
      saveSoundByBoss(next)
      return next
    })
  }, [])

  const setAlarmSound = useCallback((sound: BossCheckAlarmSound) => {
    setAlarmSoundState(sound)
    saveBossCheckAlarmSound(sound)
  }, [])

  const setAlarmVolume = useCallback((volume: number) => {
    setAlarmVolumeState(volume)
    saveBossCheckAlarmVolume(volume)
  }, [])

  const setAlarmRepeats = useCallback((repeats: BossCheckAlarmRepeats) => {
    setAlarmRepeatsState(repeats)
    saveBossCheckAlarmRepeats(repeats)
  }, [])

  const setAudioPlaying = useCallback((playing: boolean) => {
    if (playing) {
      // Unlock AudioContext on the user gesture that started playback.
      if (!startBossCheckAudioStream()) return
      setAudioPlayingState(true)
      return
    }
    setAudioPlayingState(false)
  }, [])

  // Keep the stream warm while armed (any page), so SPA nav does not drop the bus.
  useEffect(() => {
    if (!audioPlaying || soundByBoss.size === 0) return
    startBossCheckAudioStream()
    const onVisible = () => {
      if (document.visibilityState === 'visible') startBossCheckAudioStream()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [audioPlaying, soundByBoss.size])

  useBossCheckAlarms({
    bootTime,
    soundByBoss,
    activeQuestSlugs,
    alarmSound,
    alarmVolume,
    alarmRepeats,
    audioEnabled: audioPlaying && hydrated,
  })

  const value = useMemo<BossCheckSessionValue>(
    () => ({
      bootTime,
      setBootTime,
      soundByBoss,
      setBossSoundEnabled,
      alarmSound,
      setAlarmSound,
      alarmVolume,
      setAlarmVolume,
      alarmRepeats,
      setAlarmRepeats,
      audioPlaying,
      setAudioPlaying,
      activeQuestSlugs,
      hydrated,
    }),
    [
      activeQuestSlugs,
      alarmRepeats,
      alarmSound,
      alarmVolume,
      audioPlaying,
      bootTime,
      hydrated,
      setAlarmRepeats,
      setAlarmSound,
      setAlarmVolume,
      setAudioPlaying,
      setBootTime,
      setBossSoundEnabled,
      soundByBoss,
    ],
  )

  return (
    <BossCheckSessionContext.Provider value={value}>
      {children}
    </BossCheckSessionContext.Provider>
  )
}

export function useBossCheckSession(): BossCheckSessionValue {
  const ctx = useContext(BossCheckSessionContext)
  if (!ctx) {
    throw new Error('useBossCheckSession must be used within BossCheckSessionProvider')
  }
  return ctx
}
