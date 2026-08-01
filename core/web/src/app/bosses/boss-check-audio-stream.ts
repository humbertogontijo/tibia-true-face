import {
  cancelAllScheduledBossCheckAlarms,
  closeBossCheckSharedAudioContext,
  ensureBossCheckAlarmBuffer,
  getBossCheckSharedAudioContext,
  scheduleBossCheckAlarmOn,
  type BossCheckAlarmRepeats,
  type BossCheckAlarmSound,
} from './boss-check-alarm'

export type StreamAlarmSchedule = {
  id: string
  atMs: number
  sound: BossCheckAlarmSound
  volume: number
  repeats: BossCheckAlarmRepeats
}

let active = false
let wallAnchorMs = 0
let audioAnchorTime = 0
let silentAudio: HTMLAudioElement | null = null
let mediaSource: MediaElementAudioSourceNode | null = null
let masterGain: GainNode | null = null
const scheduledIds = new Set<string>()
let silentClipUrl: string | null = null
const MIN_SCHEDULE_LEAD_S = 0.05

function createSilentWavUrl(): string {
  if (silentClipUrl) return silentClipUrl

  const sampleRate = 8000
  const samples = sampleRate / 5
  const dataSize = samples * 2
  const buffer = new ArrayBuffer(44 + dataSize)
  const view = new DataView(buffer)

  const write = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) {
      view.setUint8(offset + i, text.charCodeAt(i))
    }
  }

  write(0, 'RIFF')
  view.setUint32(4, 36 + dataSize, true)
  write(8, 'WAVE')
  write(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  write(36, 'data')
  view.setUint32(40, dataSize, true)

  silentClipUrl = URL.createObjectURL(new Blob([buffer], { type: 'audio/wav' }))
  return silentClipUrl
}

function revokeSilentClipUrl(): void {
  if (!silentClipUrl) return
  URL.revokeObjectURL(silentClipUrl)
  silentClipUrl = null
}

function syncAnchor(ctx: AudioContext) {
  wallAnchorMs = Date.now()
  audioAnchorTime = ctx.currentTime + 0.08
}

function wallMsToAudioTime(atMs: number): number {
  return audioAnchorTime + (atMs - wallAnchorMs) / 1000
}

function ensurePlaybackGraph(ctx: AudioContext): GainNode | null {
  if (masterGain && masterGain.context !== ctx) {
    try {
      masterGain.disconnect()
    } catch {
      // ignore
    }
    masterGain = null
  }

  if (mediaSource && mediaSource.context !== ctx) {
    try {
      mediaSource.disconnect()
    } catch {
      // ignore
    }
    mediaSource = null
    // createMediaElementSource() is one-shot per HTMLMediaElement — recreate the element.
    if (silentAudio) {
      silentAudio.pause()
      silentAudio.removeAttribute('src')
      silentAudio.load()
      silentAudio = null
    }
  }

  if (!masterGain) {
    masterGain = ctx.createGain()
    masterGain.gain.value = 1
    masterGain.connect(ctx.destination)
  }

  if (!silentAudio) {
    silentAudio = new Audio(createSilentWavUrl())
    silentAudio.loop = true
    silentAudio.preload = 'auto'
  }

  if (!mediaSource) {
    mediaSource = ctx.createMediaElementSource(silentAudio)
    mediaSource.connect(masterGain)
  }

  // Resume + play in this call stack when invoked from a user gesture (Play).
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {})
  }
  if (silentAudio.paused) {
    void silentAudio.play().catch(() => {})
  }

  return masterGain
}

function tearDownPlaybackGraph() {
  try {
    mediaSource?.disconnect()
  } catch {
    // ignore
  }
  mediaSource = null

  try {
    masterGain?.disconnect()
  } catch {
    // ignore
  }
  masterGain = null

  if (silentAudio) {
    silentAudio.pause()
    silentAudio.removeAttribute('src')
    silentAudio.load()
    silentAudio = null
  }

  revokeSilentClipUrl()
}

/** Start silent loop playback and unlock the shared audio bus (call from a user gesture). */
export function startBossCheckAudioStream(): boolean {
  const ctx = getBossCheckSharedAudioContext()
  if (!ctx) return false

  const bus = ensurePlaybackGraph(ctx)
  if (!bus) return false

  active = true
  syncAnchor(ctx)
  return true
}

export function stopBossCheckAudioStream(): void {
  active = false
  scheduledIds.clear()
  tearDownPlaybackGraph()
}

export function clearBossCheckAudioSchedule(): void {
  scheduledIds.clear()
  cancelAllScheduledBossCheckAlarms()
}

export function resetBossCheckAudioStream(): void {
  stopBossCheckAudioStream()
  closeBossCheckSharedAudioContext()
}

export function syncBossCheckAudioStream(
  alarms: readonly StreamAlarmSchedule[],
  firedIds: ReadonlySet<string>,
  nowMs: number,
  untilMs: number,
  /** When set, past alarms at/after this time may play immediately (tab wake). */
  catchUpFromMs: number | null = null,
): void {
  if (!active) return

  const ctx = getBossCheckSharedAudioContext()
  if (!ctx || ctx.state === 'closed') return

  const bus = ensurePlaybackGraph(ctx)
  if (!bus) return

  syncAnchor(ctx)

  for (const alarm of alarms) {
    if (alarm.atMs > untilMs) continue
    if (firedIds.has(alarm.id) || scheduledIds.has(alarm.id)) continue

    const isFuture = alarm.atMs > nowMs
    // Past alarms are only present when the engine asked for wake catch-up.
    const isCatchUp = !isFuture && catchUpFromMs != null
    if (!isFuture && !isCatchUp) continue

    let audioTime = isFuture ? wallMsToAudioTime(alarm.atMs) : ctx.currentTime + MIN_SCHEDULE_LEAD_S
    const minTime = ctx.currentTime + MIN_SCHEDULE_LEAD_S
    if (audioTime < minTime) audioTime = minTime

    scheduleBossCheckAlarmOn(
      ctx,
      bus,
      alarm.sound,
      alarm.volume,
      alarm.repeats,
      audioTime,
    )
    scheduledIds.add(alarm.id)
  }
}

/** Inject alarm immediately into the same playback bus (preview). */
export function previewBossCheckAudioStream(
  sound: BossCheckAlarmSound,
  volume: number,
  repeats: BossCheckAlarmRepeats,
): void {
  if (!startBossCheckAudioStream()) return

  const ctx = getBossCheckSharedAudioContext()
  if (!ctx || ctx.state === 'closed') return

  // Keep the silent media graph unlocked for scheduled alarms, but play preview
  // straight to the destination so an engine teardown of masterGain cannot mute it.
  ensurePlaybackGraph(ctx)

  const play = () => {
    if (ctx.state === 'closed') return
    scheduleBossCheckAlarmOn(
      ctx,
      ctx.destination,
      sound,
      volume,
      repeats,
      ctx.currentTime + MIN_SCHEDULE_LEAD_S,
    )
  }

  const run = () => {
    void ensureBossCheckAlarmBuffer(sound, volume, repeats).finally(play)
  }

  if (ctx.state === 'suspended') {
    void ctx.resume().then(run).catch(run)
    return
  }

  run()
}
