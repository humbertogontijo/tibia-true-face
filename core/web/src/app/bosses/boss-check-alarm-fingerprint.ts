'use client'

import { useEffect, useState } from 'react'
import {
  ensureBossCheckAlarmBuffer,
  totalBossCheckAlarmDurationS,
  type BossCheckAlarmRepeats,
  type BossCheckAlarmSound,
} from './boss-check-alarm'

/** Number of RMS samples that describe one alarm buffer (the visual fingerprint). */
export const BOSS_CHECK_ALARM_FINGERPRINT_BINS = 32

type FingerprintCacheEntry = {
  fingerprint: Float32Array
  /** Exact rendered buffer duration in ms. */
  durationMs: number
}

const fingerprintCache = new Map<string, FingerprintCacheEntry>()

/** Used until OfflineAudioContext finishes — still paints selection on the axis. */
const PLACEHOLDER_FINGERPRINT = Float32Array.from([
  0.35, 1, 0.25, 1, 0.25, 1, 0.15, 0.05,
])

function fingerprintCacheKey(
  sound: BossCheckAlarmSound,
  volume: number,
  repeats: number,
): string {
  return `${sound}:${volume}:${repeats}:${BOSS_CHECK_ALARM_FINGERPRINT_BINS}`
}

/** Downsample an AudioBuffer to a normalized 0..1 RMS envelope. */
export function audioBufferToFingerprint(
  buffer: AudioBuffer,
  bins: number = BOSS_CHECK_ALARM_FINGERPRINT_BINS,
): Float32Array {
  const channel = buffer.getChannelData(0)
  const out = new Float32Array(bins)
  if (channel.length === 0 || bins <= 0) return out

  const binSize = Math.max(1, Math.floor(channel.length / bins))
  let peak = 0
  for (let i = 0; i < bins; i++) {
    const start = i * binSize
    const end = Math.min(channel.length, start + binSize)
    let sum = 0
    for (let s = start; s < end; s++) {
      const v = channel[s] ?? 0
      sum += v * v
    }
    const rms = Math.sqrt(sum / Math.max(1, end - start))
    out[i] = rms
    if (rms > peak) peak = rms
  }

  if (peak > 0) {
    for (let i = 0; i < bins; i++) {
      out[i] = out[i]! / peak
    }
  }
  return out
}

export async function loadBossCheckAlarmFingerprint(
  sound: BossCheckAlarmSound,
  volume: number,
  repeats: BossCheckAlarmRepeats | number,
): Promise<FingerprintCacheEntry | null> {
  const key = fingerprintCacheKey(sound, volume, repeats)
  const cached = fingerprintCache.get(key)
  if (cached) return cached

  const buffer = await ensureBossCheckAlarmBuffer(sound, volume, repeats)
  if (!buffer) return null

  const entry: FingerprintCacheEntry = {
    fingerprint: audioBufferToFingerprint(buffer),
    durationMs: buffer.duration * 1000,
  }
  fingerprintCache.set(key, entry)
  return entry
}

export function bossCheckAlarmDurationMs(
  sound: BossCheckAlarmSound,
  repeats: BossCheckAlarmRepeats | number,
): number {
  return totalBossCheckAlarmDurationS(sound, repeats) * 1000
}

/**
 * Loads the RMS fingerprint from the real OfflineAudioContext alarm buffer.
 * Until ready, returns a placeholder so selection still paints on the timeline.
 */
export function useBossCheckAlarmFingerprint(
  sound: BossCheckAlarmSound,
  volume: number,
  repeats: BossCheckAlarmRepeats,
): {
  fingerprint: Float32Array | null
  durationMs: number
} {
  const [fingerprint, setFingerprint] = useState<Float32Array | null>(() => {
    if (volume <= 0) return null
    return (
      fingerprintCache.get(fingerprintCacheKey(sound, volume, repeats))
        ?.fingerprint ?? PLACEHOLDER_FINGERPRINT
    )
  })
  const [durationMs, setDurationMs] = useState(() => {
    if (volume <= 0) return 0
    return (
      fingerprintCache.get(fingerprintCacheKey(sound, volume, repeats))
        ?.durationMs ?? bossCheckAlarmDurationMs(sound, repeats)
    )
  })

  useEffect(() => {
    let cancelled = false

    if (volume <= 0) {
      setFingerprint(null)
      setDurationMs(0)
      return
    }

    const key = fingerprintCacheKey(sound, volume, repeats)
    const cached = fingerprintCache.get(key)
    if (cached) {
      setFingerprint(cached.fingerprint)
      setDurationMs(cached.durationMs)
      return
    }

    setDurationMs(bossCheckAlarmDurationMs(sound, repeats))
    setFingerprint(PLACEHOLDER_FINGERPRINT)

    void loadBossCheckAlarmFingerprint(sound, volume, repeats).then((next) => {
      if (cancelled || !next) return
      setFingerprint(next.fingerprint)
      setDurationMs(next.durationMs)
    })

    return () => {
      cancelled = true
    }
  }, [repeats, sound, volume])

  return { fingerprint, durationMs }
}

/** Bars of fake ambient floor on each side of a stamp. */
const AMBIENT_PAD_BARS = 1
/** Per-stamp gain kept modest so overlaps read as taller stacks. */
const STAMP_GAIN = 0.42

function envelopePeakAmp(envelope: Float32Array): number {
  let peakAmp = 0
  for (let i = 0; i < envelope.length; i++) {
    peakAmp = Math.max(peakAmp, envelope[i] ?? 0)
  }
  return Math.max(0.55, peakAmp)
}

function paintAmbientSkirt(
  ambient: Float32Array,
  startBar: number,
  endBar: number,
  barCount: number,
) {
  const skirtStart = Math.max(0, startBar - AMBIENT_PAD_BARS)
  const skirtEnd = Math.min(barCount - 1, endBar + AMBIENT_PAD_BARS)
  for (let b = skirtStart; b <= skirtEnd; b++) {
    if (b >= startBar && b <= endBar) continue
    const dist = b < startBar ? startBar - b : b - endBar
    const falloff = 1 - dist / (AMBIENT_PAD_BARS + 1)
    const wobble = 0.08 + ((b * 37) % 7) / 80
    ambient[b] = Math.max(ambient[b] ?? 0, wobble * falloff)
  }
}

/**
 * Extra hold on the first ("now") bar after a check: :00:00 still lights
 * bar 0 at :00:59. Does not widen future stamps.
 */
export const BOSS_CHECK_NOW_BAR_LOOKBACK_MS = 59_000

/**
 * Mix alarm fingerprints onto the timeline at each check time.
 * Future stamps use real alarm duration (min one bar).
 * Peaks in the last 59s before "now" only paint bar 0 — they do not widen.
 * A short ambient skirt sits only beside stamps — silence elsewhere stays flat.
 */
export function composeFingerprintBars(options: {
  barCount: number
  windowStartMs: number
  windowEndMs: number
  peaks: readonly { atMs: number }[]
  fingerprint: Float32Array | null
  alarmDurationMs: number
}): { height: number; isPeak: boolean }[] {
  const {
    barCount,
    windowStartMs,
    windowEndMs,
    peaks,
    fingerprint,
    alarmDurationMs,
  } = options
  const span = Math.max(1, windowEndMs - windowStartMs)
  const levels = new Float32Array(barCount)
  const ambient = new Float32Array(barCount)
  const envelope = fingerprint && fingerprint.length > 0 ? fingerprint : PLACEHOLDER_FINGERPRINT
  const widthBars = Math.max(1, Math.round((alarmDurationMs / span) * barCount))

  if (peaks.length > 0) {
    for (const peak of peaks) {
      // Recent past: light only the leftmost "now" bar (no wider stamp).
      if (peak.atMs < windowStartMs) {
        if (peak.atMs >= windowStartMs - BOSS_CHECK_NOW_BAR_LOOKBACK_MS) {
          levels[0] += envelopePeakAmp(envelope) * STAMP_GAIN
          paintAmbientSkirt(ambient, 0, 0, barCount)
        }
        continue
      }

      const startX = (peak.atMs - windowStartMs) / span
      if (startX >= 1) continue

      const startBar = Math.min(
        barCount - 1,
        Math.max(0, Math.floor(startX * barCount)),
      )
      const width = Math.min(barCount - startBar, widthBars)
      const endBar = startBar + width - 1

      if (width <= 1) {
        levels[startBar] += envelopePeakAmp(envelope) * STAMP_GAIN
      } else {
        for (let i = 0; i < width; i++) {
          const b = startBar + i
          const local = (i + 0.5) / width
          const fi = Math.min(
            envelope.length - 1,
            Math.max(0, Math.floor(local * envelope.length)),
          )
          levels[b] += (envelope[fi] ?? 0) * STAMP_GAIN
        }
      }

      paintAmbientSkirt(ambient, startBar, endBar, barCount)
    }
  }

  return Array.from({ length: barCount }, (_, i) => {
    const stamped = levels[i] ?? 0
    const skirt = ambient[i] ?? 0
    if (stamped <= 0 && skirt <= 0) {
      return { height: 0.08, isPeak: false }
    }
    if (stamped <= 0) {
      return { height: 0.08 + skirt, isPeak: false }
    }
    // Soft base + additive stamps so 1× vs 2× overlap stays readable.
    return {
      height: Math.min(1, 0.14 + stamped),
      isPeak: true,
    }
  })
}
