import { bossCheckListHorizonMs, formatServerBootTime, type ServerBootTime } from '@tibia-true-face/shared'
import {
  ensureBossCheckAlarmBuffer,
  type BossCheckAlarmRepeats,
  type BossCheckAlarmSound,
} from './boss-check-alarm'
import {
  BOSS_CHECK_ALARM_CATCHUP_GRACE_MS,
  listCatchUpBossCheckAlarms,
  listDueBossCheckAlarms,
  listSchedulableBossCheckAlarms,
  nextBossCheckAlarmAtMs,
} from './boss-check-alarm-schedule'
import {
  isBossCheckAlarmFired,
  loadFiredBossCheckAlarms,
  markBossCheckAlarmFired,
  type BossCheckAlarmEvent,
} from './boss-check-alarm-store'
import {
  clearBossCheckAudioSchedule,
  resetBossCheckAudioStream,
  startBossCheckAudioStream,
  stopBossCheckAudioStream,
  syncBossCheckAudioStream,
} from './boss-check-audio-stream'

export type BossCheckAlarmEngineConfig = {
  bootTime: ServerBootTime
  enabledBossIds: ReadonlySet<string>
  activeQuestSlugs: ReadonlySet<string>
  sound: BossCheckAlarmSound
  volume: number
  repeats: BossCheckAlarmRepeats
  /** When false, scheduled alarm audio is cleared (playhead still tracks wall clock). */
  audioEnabled: boolean
}

const POLL_MS = 1000
const MAX_TIMEOUT_MS = 2_147_483_647

export class BossCheckAlarmEngine {
  private config: BossCheckAlarmEngineConfig | null = null
  private pollId: number | null = null
  private timeoutId: number | null = null
  private running = false
  private lastBootKey = ''
  private lastScheduleKey = ''
  private lastEngineKey = ''
  private syncGeneration = 0
  private catchUpMode = false

  start(config: BossCheckAlarmEngineConfig) {
    this.config = config
    if (this.running) {
      this.reschedule()
      return
    }

    this.running = true
    this.bindLifecycle()
    this.pollId = window.setInterval(() => {
      this.tick(Date.now(), false)
    }, POLL_MS)
    this.tick(Date.now(), true)
    this.reschedule()
  }

  stop() {
    this.running = false
    this.config = null
    this.lastBootKey = ''
    this.lastScheduleKey = ''
    this.lastEngineKey = ''
    this.syncGeneration = 0
    this.catchUpMode = false
    stopBossCheckAudioStream()
    if (this.pollId != null) {
      window.clearInterval(this.pollId)
      this.pollId = null
    }
    if (this.timeoutId != null) {
      window.clearTimeout(this.timeoutId)
      this.timeoutId = null
    }
    this.unbindLifecycle()
  }

  private bindLifecycle() {
    document.addEventListener('visibilitychange', this.onLifecycle)
    window.addEventListener('focus', this.onLifecycle)
    window.addEventListener('pageshow', this.onLifecycle)
  }

  private unbindLifecycle() {
    document.removeEventListener('visibilitychange', this.onLifecycle)
    window.removeEventListener('focus', this.onLifecycle)
    window.removeEventListener('pageshow', this.onLifecycle)
  }

  private onLifecycle = () => {
    if (document.visibilityState === 'hidden') return
    this.catchUpMode = true
    this.tick(Date.now(), true)
    this.reschedule()
  }

  private scheduleKey(config: BossCheckAlarmEngineConfig): string {
    return `${config.sound}:${config.volume}:${config.repeats}`
  }

  private engineKey(config: BossCheckAlarmEngineConfig): string {
    return `${formatServerBootTime(config.bootTime)}:${[...config.enabledBossIds].sort().join(',')}:${[...config.activeQuestSlugs].sort().join(',')}:${this.scheduleKey(config)}:${config.audioEnabled ? '1' : '0'}`
  }

  private syncAudioStream(force = false) {
    const config = this.config
    if (!config || config.enabledBossIds.size === 0 || !config.audioEnabled) {
      clearBossCheckAudioSchedule()
      stopBossCheckAudioStream()
      this.lastEngineKey = config ? this.engineKey(config) : ''
      return
    }

    const currentKey = this.engineKey(config)
    const keyChanged = currentKey !== this.lastEngineKey
    if (!force && !keyChanged) return
    this.lastEngineKey = currentKey

    const bootKey = formatServerBootTime(config.bootTime)
    if (bootKey !== this.lastBootKey) {
      resetBossCheckAudioStream()
      this.lastBootKey = bootKey
      this.lastScheduleKey = ''
    }

    const scheduleKey = this.scheduleKey(config)
    if (scheduleKey !== this.lastScheduleKey || keyChanged) {
      // Key change includes audioEnabled play → clear and re-anchor to wall clock.
      clearBossCheckAudioSchedule()
      this.lastScheduleKey = scheduleKey
    }

    startBossCheckAudioStream()

    const generation = ++this.syncGeneration
    void ensureBossCheckAlarmBuffer(config.sound, config.volume, config.repeats)
      .then(() => {
        if (generation !== this.syncGeneration || this.config !== config) return

        const syncNowMs = Date.now()
        const syncHorizonMs = bossCheckListHorizonMs(new Date(syncNowMs))
        const catchUpGraceMs = this.catchUpMode ? BOSS_CHECK_ALARM_CATCHUP_GRACE_MS : 0
        const syncUpcoming = listSchedulableBossCheckAlarms(
          config.bootTime,
          config.enabledBossIds,
          config.activeQuestSlugs,
          syncNowMs,
          syncHorizonMs,
          catchUpGraceMs,
        )

        syncBossCheckAudioStream(
          syncUpcoming.map((alarm) => ({
            id: alarm.id,
            atMs: alarm.atMs,
            sound: config.sound,
            volume: config.volume,
            repeats: config.repeats,
          })),
          loadFiredBossCheckAlarms(syncNowMs),
          syncNowMs,
          syncHorizonMs,
          catchUpGraceMs,
        )
        this.catchUpMode = false
      })
      .catch((err) => {
        console.warn('[boss-check-alarm] buffer render failed', err)
      })
  }

  private reschedule() {
    if (this.timeoutId != null) {
      window.clearTimeout(this.timeoutId)
      this.timeoutId = null
    }

    const config = this.config
    const nowMs = Date.now()
    this.syncAudioStream(true)

    if (!config || config.enabledBossIds.size === 0) return

    const nextAt = nextBossCheckAlarmAtMs(
      config.bootTime,
      config.enabledBossIds,
      config.activeQuestSlugs,
      nowMs,
    )
    if (nextAt == null) return

    const delay = Math.max(0, nextAt - nowMs)
    this.timeoutId = window.setTimeout(
      () => {
        this.timeoutId = null
        this.tick(Date.now(), true)
        this.reschedule()
      },
      Math.min(delay, MAX_TIMEOUT_MS),
    )
  }

  private tick(nowMs: number, syncAudio: boolean) {
    const config = this.config
    if (!config || config.enabledBossIds.size === 0) return

    if (syncAudio) {
      this.syncAudioStream(true)
    }

    const due = this.catchUpMode
      ? listCatchUpBossCheckAlarms(
          config.bootTime,
          config.enabledBossIds,
          config.activeQuestSlugs,
          nowMs,
        )
      : listDueBossCheckAlarms(
          config.bootTime,
          config.enabledBossIds,
          config.activeQuestSlugs,
          nowMs,
        )
    for (const alarm of due) {
      this.markAlarmFired(alarm)
    }
  }

  /** Bookkeeping only — audio is pre-scheduled on the silent stream bus. */
  private markAlarmFired(alarm: BossCheckAlarmEvent): void {
    if (isBossCheckAlarmFired(alarm.id)) return
    markBossCheckAlarmFired(alarm.id)
  }
}

export const bossCheckAlarmEngine = new BossCheckAlarmEngine()
