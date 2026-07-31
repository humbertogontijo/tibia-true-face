import { useEffect, useMemo } from 'react'
import type { ServerBootTime } from '@tibia-true-face/shared'
import type { BossCheckAlarmRepeats, BossCheckAlarmSound } from './boss-check-alarm'
import { previewBossCheckAudioStream } from './boss-check-audio-stream'
import {
  bossCheckAlarmEngine,
  type BossCheckAlarmEngineConfig,
} from './boss-check-alarm-engine'
import { bossCheckAlarmId } from './boss-check-alarm-store'

export { bossCheckAlarmId }

export function useBossCheckAlarms(options: {
  bootTime: ServerBootTime
  soundByBoss: ReadonlySet<string>
  activeQuestSlugs: ReadonlySet<string>
  alarmSound: BossCheckAlarmSound
  alarmVolume: number
  alarmRepeats: BossCheckAlarmRepeats
  /** Master play/stop for scheduled alarm audio (wall-clock synced on play). */
  audioEnabled: boolean
}) {
  const {
    bootTime,
    soundByBoss,
    activeQuestSlugs,
    alarmSound,
    alarmVolume,
    alarmRepeats,
    audioEnabled,
  } = options

  const engineConfig = useMemo<BossCheckAlarmEngineConfig>(
    () => ({
      bootTime,
      enabledBossIds: soundByBoss,
      activeQuestSlugs,
      sound: alarmSound,
      volume: alarmVolume,
      repeats: alarmRepeats,
      audioEnabled,
    }),
    [
      activeQuestSlugs,
      alarmRepeats,
      alarmSound,
      alarmVolume,
      audioEnabled,
      bootTime,
      soundByBoss,
    ],
  )

  useEffect(() => {
    bossCheckAlarmEngine.start(engineConfig)
    return () => {
      bossCheckAlarmEngine.stop()
    }
  }, [engineConfig])
}

export function previewBossCheckAlarm(
  alarmSound: BossCheckAlarmSound,
  alarmVolume: number,
  alarmRepeats: BossCheckAlarmRepeats,
) {
  previewBossCheckAudioStream(alarmSound, alarmVolume, alarmRepeats)
}
