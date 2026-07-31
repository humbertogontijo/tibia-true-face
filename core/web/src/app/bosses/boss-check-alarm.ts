export const BOSS_CHECK_ALARM_SOUND_KEY = 'tibiaTrueFace:bosses:checkAlarmSound'
export const BOSS_CHECK_ALARM_VOLUME_KEY = 'tibiaTrueFace:bosses:checkAlarmVolume'
export const BOSS_CHECK_ALARM_REPEATS_KEY = 'tibiaTrueFace:bosses:checkAlarmRepeats'

export const BOSS_CHECK_ALARM_SOUNDS = ['chime', 'pulse', 'bell', 'horn'] as const
export type BossCheckAlarmSound = (typeof BOSS_CHECK_ALARM_SOUNDS)[number]

export const BOSS_CHECK_ALARM_REPEAT_OPTIONS = [1, 2, 3, 4, 5] as const
export type BossCheckAlarmRepeats = (typeof BOSS_CHECK_ALARM_REPEAT_OPTIONS)[number]

export const DEFAULT_BOSS_CHECK_ALARM_SOUND: BossCheckAlarmSound = 'pulse'
export const DEFAULT_BOSS_CHECK_ALARM_VOLUME = 70
export const DEFAULT_BOSS_CHECK_ALARM_REPEATS: BossCheckAlarmRepeats = 1

const BASE_GAIN = 0.055
const REPEAT_GAP_S = 0.9

export const BOSS_CHECK_ALARM_DURATION_S: Record<BossCheckAlarmSound, number> = {
  chime: 0.55,
  pulse: 0.65,
  bell: 0.85,
  horn: 1.15,
}

let sharedAudioContext: AudioContext | null = null

function createAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const Ctx =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctx) return null
  return new Ctx()
}

export function getBossCheckSharedAudioContext(): AudioContext | null {
  if (sharedAudioContext?.state === 'closed') {
    sharedAudioContext = null
  }
  sharedAudioContext ??= createAudioContext()
  return sharedAudioContext
}

export function closeBossCheckSharedAudioContext(): void {
  if (sharedAudioContext && sharedAudioContext.state !== 'closed') {
    void sharedAudioContext.close()
  }
  sharedAudioContext = null
}

function tone(
  ctx: BaseAudioContext,
  dest: AudioNode,
  at: number,
  freq: number,
  dur: number,
  gain: number,
  type: OscillatorType = 'square',
  attack = 0.006,
) {
  if (gain <= 0) return

  const osc = ctx.createOscillator()
  const env = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, at)
  env.gain.setValueAtTime(0, at)
  env.gain.linearRampToValueAtTime(gain, at + attack)
  env.gain.linearRampToValueAtTime(0, at + dur)
  osc.connect(env)
  env.connect(dest)
  osc.start(at)
  osc.stop(at + dur + 0.04)
  trackScheduledNode(ctx, osc)
}

function playChime(ctx: BaseAudioContext, dest: AudioNode, t0: number, peakGain: number) {
  const bus = ctx.createGain()
  bus.connect(dest)
  tone(ctx, bus, t0, 1318.5, 0.32, peakGain, 'sine')
  tone(ctx, bus, t0, 2637, 0.18, peakGain * 0.25, 'sine')
  tone(ctx, bus, t0 + 0.04, 987.8, 0.22, peakGain * 0.2, 'sine')
}

function playPulse(ctx: BaseAudioContext, dest: AudioNode, t0: number, peakGain: number) {
  const bus = ctx.createGain()
  bus.connect(dest)
  const beep = 0.11
  const gap = 0.09
  for (let i = 0; i < 3; i++) {
    tone(ctx, bus, t0 + i * (beep + gap), 880, beep, peakGain, 'square')
  }
}

function playBell(ctx: BaseAudioContext, dest: AudioNode, t0: number, peakGain: number) {
  const bus = ctx.createGain()
  bus.connect(dest)
  const notes = [523.25, 659.25, 783.99, 1046.5]
  let at = 0
  for (const freq of notes) {
    tone(ctx, bus, t0 + at, freq, 0.14, peakGain * 0.9, 'square', 0.004)
    at += 0.17
  }
}

function playHorn(ctx: BaseAudioContext, dest: AudioNode, t0: number, peakGain: number) {
  const bus = ctx.createGain()
  bus.connect(dest)
  const step = 0.17
  const pattern = [440, 554.37, 440, 554.37, 440, 554.37]
  for (let i = 0; i < pattern.length; i++) {
    tone(ctx, bus, t0 + i * step, pattern[i], step * 0.82, peakGain * 0.85, 'square')
  }
}

function playAlarmOnce(
  ctx: BaseAudioContext,
  dest: AudioNode,
  sound: BossCheckAlarmSound,
  t0: number,
  peakGain: number,
): void {
  switch (sound) {
    case 'pulse':
      playPulse(ctx, dest, t0, peakGain)
      break
    case 'bell':
      playBell(ctx, dest, t0, peakGain)
      break
    case 'horn':
      playHorn(ctx, dest, t0, peakGain)
      break
    case 'chime':
    default:
      playChime(ctx, dest, t0, peakGain)
      break
  }
}

function clampRepeats(repeats: number): number {
  return Math.min(
    BOSS_CHECK_ALARM_REPEAT_OPTIONS[BOSS_CHECK_ALARM_REPEAT_OPTIONS.length - 1],
    Math.max(BOSS_CHECK_ALARM_REPEAT_OPTIONS[0], Math.round(repeats)),
  )
}

function peakGainForVolume(volume: number): number {
  return BASE_GAIN * (Math.min(100, Math.max(0, volume)) / 100)
}

function alarmCacheKey(sound: BossCheckAlarmSound, volume: number, repeats: number): string {
  return `${sound}:${volume}:${repeats}`
}

function audioBufferHasSignal(buffer: AudioBuffer, minPeak = 1e-5): boolean {
  const channels = buffer.numberOfChannels
  for (let ch = 0; ch < channels; ch++) {
    const data = buffer.getChannelData(ch)
    for (let i = 0; i < data.length; i++) {
      if (Math.abs(data[i]) >= minPeak) return true
    }
  }
  return false
}

const alarmBufferCache = new Map<string, AudioBuffer>()
const alarmBufferPending = new Map<string, Promise<AudioBuffer | null>>()

/** Active scheduled playback nodes — stopped when the schedule is cleared. */
const activeScheduledNodes = new Set<AudioScheduledSourceNode>()

function isOfflineAudioContext(ctx: BaseAudioContext): boolean {
  return 'startRendering' in ctx
}

/**
 * Track live-graph nodes only. OfflineAudioContext oscillators share playAlarmOnce for
 * buffer/fingerprint renders; cancelling those mid-render caches a silent buffer and
 * mutes both preview and scheduled alarms.
 */
function trackScheduledNode(ctx: BaseAudioContext, node: AudioScheduledSourceNode): void {
  if (isOfflineAudioContext(ctx)) return

  activeScheduledNodes.add(node)
  const cleanup = () => {
    activeScheduledNodes.delete(node)
  }
  node.addEventListener('ended', cleanup, { once: true })
}

export function cancelAllScheduledBossCheckAlarms(): void {
  for (const node of activeScheduledNodes) {
    try {
      node.stop()
    } catch {
      // already stopped
    }
    try {
      node.disconnect()
    } catch {
      // ignore
    }
  }
  activeScheduledNodes.clear()
}

export function totalBossCheckAlarmDurationS(
  sound: BossCheckAlarmSound,
  repeats: number,
): number {
  const count = clampRepeats(repeats)
  const cycle = BOSS_CHECK_ALARM_DURATION_S[sound] + REPEAT_GAP_S
  return (count - 1) * cycle + BOSS_CHECK_ALARM_DURATION_S[sound] + 0.12
}

function scheduleAlarmBufferOn(
  ctx: AudioContext,
  dest: AudioNode,
  buffer: AudioBuffer,
  startAt: number,
): void {
  if (ctx.state === 'closed' || startAt <= ctx.currentTime) return

  const source = ctx.createBufferSource()
  source.buffer = buffer
  source.connect(dest)
  trackScheduledNode(ctx, source)
  source.start(startAt)
}

function scheduleAlarmOscillatorsOn(
  ctx: AudioContext,
  dest: AudioNode,
  sound: BossCheckAlarmSound,
  volume: number,
  repeats: number,
  startAt: number,
): void {
  if (ctx.state === 'closed' || startAt <= ctx.currentTime) return

  const peakGain = peakGainForVolume(volume)
  if (peakGain <= 0) return

  const count = clampRepeats(repeats)
  const cycle = BOSS_CHECK_ALARM_DURATION_S[sound] + REPEAT_GAP_S

  for (let i = 0; i < count; i++) {
    playAlarmOnce(ctx, dest, sound, startAt + i * cycle, peakGain)
  }
}

/** Pre-render alarm audio so scheduled playback needs no main-thread work at fire time. */
export async function ensureBossCheckAlarmBuffer(
  sound: BossCheckAlarmSound,
  volume: number,
  repeats: number,
): Promise<AudioBuffer | null> {
  const key = alarmCacheKey(sound, volume, repeats)
  const cached = alarmBufferCache.get(key)
  if (cached) {
    if (audioBufferHasSignal(cached)) return cached
    alarmBufferCache.delete(key)
  }

  const pending = alarmBufferPending.get(key)
  if (pending) return pending

  const renderPromise = (async () => {
    if (typeof window === 'undefined') return null

    const OfflineCtx =
      window.OfflineAudioContext ??
      (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext })
        .webkitOfflineAudioContext
    if (!OfflineCtx) return null

    const peakGain = peakGainForVolume(volume)
    if (peakGain <= 0) return null

    const count = clampRepeats(repeats)
    const cycle = BOSS_CHECK_ALARM_DURATION_S[sound] + REPEAT_GAP_S
    const duration = totalBossCheckAlarmDurationS(sound, repeats)
    const sampleRate = 44_100
    const offline = new OfflineCtx(1, Math.ceil(duration * sampleRate), sampleRate)

    for (let i = 0; i < count; i++) {
      playAlarmOnce(offline, offline.destination, sound, i * cycle, peakGain)
    }

    const buffer = await offline.startRendering()
    // Defensive: a cancelled/interrupted offline render can yield silence; never cache it
    // or preview/alarms will play muted audio forever for this key.
    if (!audioBufferHasSignal(buffer)) return null

    alarmBufferCache.set(key, buffer)
    return buffer
  })()

  alarmBufferPending.set(key, renderPromise)
  try {
    return await renderPromise
  } finally {
    alarmBufferPending.delete(key)
  }
}

/** Schedule pre-rendered alarm audio on the shared bus at an absolute AudioContext time. */
export function scheduleBossCheckAlarmOn(
  ctx: AudioContext,
  dest: AudioNode,
  sound: BossCheckAlarmSound,
  volume: number,
  repeats: number,
  startAt: number,
): void {
  if (ctx.state === 'closed' || startAt <= ctx.currentTime) return
  if (peakGainForVolume(volume) <= 0) return

  const key = alarmCacheKey(sound, volume, repeats)
  const buffer = alarmBufferCache.get(key)
  if (buffer) {
    if (audioBufferHasSignal(buffer)) {
      scheduleAlarmBufferOn(ctx, dest, buffer, startAt)
      return
    }
    alarmBufferCache.delete(key)
  }

  scheduleAlarmOscillatorsOn(ctx, dest, sound, volume, repeats, startAt)
  void ensureBossCheckAlarmBuffer(sound, volume, repeats)
}

export function isBossCheckAlarmSound(value: string): value is BossCheckAlarmSound {
  return (BOSS_CHECK_ALARM_SOUNDS as readonly string[]).includes(value)
}

export function loadBossCheckAlarmSound(): BossCheckAlarmSound {
  if (typeof window === 'undefined') return DEFAULT_BOSS_CHECK_ALARM_SOUND
  try {
    const raw = localStorage.getItem(BOSS_CHECK_ALARM_SOUND_KEY)
    if (raw && isBossCheckAlarmSound(raw)) return raw
  } catch {
    // ignore
  }
  return DEFAULT_BOSS_CHECK_ALARM_SOUND
}

export function saveBossCheckAlarmSound(sound: BossCheckAlarmSound) {
  localStorage.setItem(BOSS_CHECK_ALARM_SOUND_KEY, sound)
}

export function loadBossCheckAlarmVolume(): number {
  if (typeof window === 'undefined') return DEFAULT_BOSS_CHECK_ALARM_VOLUME
  try {
    const raw = localStorage.getItem(BOSS_CHECK_ALARM_VOLUME_KEY)
    if (!raw) return DEFAULT_BOSS_CHECK_ALARM_VOLUME
    const n = Number(raw)
    if (!Number.isFinite(n)) return DEFAULT_BOSS_CHECK_ALARM_VOLUME
    return Math.min(100, Math.max(0, Math.round(n)))
  } catch {
    return DEFAULT_BOSS_CHECK_ALARM_VOLUME
  }
}

export function saveBossCheckAlarmVolume(volume: number) {
  localStorage.setItem(BOSS_CHECK_ALARM_VOLUME_KEY, String(Math.min(100, Math.max(0, Math.round(volume)))))
}

export function isBossCheckAlarmRepeats(value: number): value is BossCheckAlarmRepeats {
  return (BOSS_CHECK_ALARM_REPEAT_OPTIONS as readonly number[]).includes(value)
}

export function loadBossCheckAlarmRepeats(): BossCheckAlarmRepeats {
  if (typeof window === 'undefined') return DEFAULT_BOSS_CHECK_ALARM_REPEATS
  try {
    const raw = localStorage.getItem(BOSS_CHECK_ALARM_REPEATS_KEY)
    if (!raw) return DEFAULT_BOSS_CHECK_ALARM_REPEATS
    const n = Number(raw)
    if (isBossCheckAlarmRepeats(n)) return n
  } catch {
    // ignore
  }
  return DEFAULT_BOSS_CHECK_ALARM_REPEATS
}

export function saveBossCheckAlarmRepeats(repeats: BossCheckAlarmRepeats) {
  localStorage.setItem(BOSS_CHECK_ALARM_REPEATS_KEY, String(repeats))
}
