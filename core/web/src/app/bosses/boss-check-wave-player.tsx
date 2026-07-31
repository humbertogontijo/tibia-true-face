'use client'

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { Play, Square } from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  BOSS_CHECK_NOW_BAR_LOOKBACK_MS,
  composeFingerprintBars,
} from './boss-check-alarm-fingerprint'

/** More, thinner bars for a denser fingerprint. */
export const BOSS_CHECK_WAVE_BAR_COUNT = 72
const AXIS_TICK_MS = 15 * 60_000

const SILENT_BARS = Array.from({ length: BOSS_CHECK_WAVE_BAR_COUNT }, () => ({
  height: 0.08,
  isPeak: false,
}))

function clamp01(n: number): number {
  if (n <= 0) return 0
  if (n >= 1) return 1
  return n
}

/** Wall-clock marks every 15 minutes inside the window. */
export function listFifteenMinuteTicks(
  windowStartMs: number,
  windowEndMs: number,
): number[] {
  const first = Math.ceil(windowStartMs / AXIS_TICK_MS) * AXIS_TICK_MS
  const ticks: number[] = []
  for (let t = first; t < windowEndMs; t += AXIS_TICK_MS) {
    if (t > windowStartMs) ticks.push(t)
  }
  return ticks
}

export type BossCheckWavePeak = {
  atMs: number
  label?: string
}

/** Same bar index used when stamping a peak onto the fingerprint. */
export function bossCheckPeakBarIndex(
  atMs: number,
  windowStartMs: number,
  windowEndMs: number,
  barCount: number,
): number | null {
  if (atMs < windowStartMs) {
    // Lookback peaks only light bar 0 (see composeFingerprintBars).
    return atMs >= windowStartMs - BOSS_CHECK_NOW_BAR_LOOKBACK_MS ? 0 : null
  }
  const span = Math.max(1, windowEndMs - windowStartMs)
  const startX = (atMs - windowStartMs) / span
  if (startX >= 1) return null
  return Math.min(barCount - 1, Math.max(0, Math.floor(startX * barCount)))
}

/**
 * Scrub time from pointer X. When close to a check, snap to that peak's
 * real atMs for the label, and pin the marker to the stamped bar's center
 * so hover lines up with the fingerprint (not the continuous schedule x).
 */
export function resolveBossCheckWaveHover(options: {
  x: number
  windowStartMs: number
  windowEndMs: number
  barCount: number
  peaks: readonly BossCheckWavePeak[]
}): { x: number; atMs: number } {
  const { x, windowStartMs, windowEndMs, barCount, peaks } = options
  const span = Math.max(1, windowEndMs - windowStartMs)
  const scrubMs = windowStartMs + clamp01(x) * span
  const snapMs = span / Math.max(1, barCount)

  let bestPeak: BossCheckWavePeak | null = null
  let bestBarIndex: number | null = null
  let bestDist = Number.POSITIVE_INFINITY
  for (const peak of peaks) {
    const idx = bossCheckPeakBarIndex(
      peak.atMs,
      windowStartMs,
      windowEndMs,
      barCount,
    )
    if (idx == null) continue
    // Compare to the visible scrub position; lookback peaks sit at the left edge.
    const peakScrubMs =
      peak.atMs < windowStartMs ? windowStartMs : peak.atMs
    const dist = Math.abs(peakScrubMs - scrubMs)
    if (dist < bestDist) {
      bestDist = dist
      bestPeak = peak
      bestBarIndex = idx
    }
  }

  if (bestPeak && bestBarIndex != null && bestDist <= snapMs) {
    return {
      // Center of the flex slot that paints this stamp.
      x: clamp01((bestBarIndex + 0.5) / Math.max(1, barCount)),
      atMs: bestPeak.atMs,
    }
  }
  return { x: clamp01(x), atMs: scrubMs }
}

type BossCheckWavePlayerProps = {
  peaks: readonly BossCheckWavePeak[]
  windowStartMs: number
  windowEndMs: number
  fingerprint: Float32Array | null
  alarmDurationMs: number
  formatTime: (ms: number) => string
  peaksLabel: string
  playing: boolean
  onPlayingChange: (playing: boolean) => void
  playLabel: string
  stopLabel: string
  className?: string
}

/**
 * Media-player-style live fingerprint.
 * "Now" is pinned to the left edge; the track shows upcoming check audio.
 * Play/stop toggles scheduled alarm audio (re-anchored to wall clock on play).
 */
export function BossCheckWavePlayer({
  peaks,
  windowStartMs,
  windowEndMs,
  fingerprint,
  alarmDurationMs,
  formatTime,
  peaksLabel,
  playing,
  onPlayingChange,
  playLabel,
  stopLabel,
  className,
}: BossCheckWavePlayerProps) {
  const span = Math.max(1, windowEndMs - windowStartMs)
  const formatTimeRef = useRef(formatTime)
  formatTimeRef.current = formatTime

  const nowLabelRef = useRef<HTMLSpanElement>(null)
  const trackRef = useRef<HTMLDivElement>(null)
  const rafRef = useRef(0)
  const [mounted, setMounted] = useState(false)
  const [hover, setHover] = useState<{ x: number; atMs: number } | null>(null)

  const hasMix = mounted && peaks.length > 0

  useEffect(() => {
    setMounted(true)
  }, [])

  // Keep the left "now" timestamp fresh (playhead stays fixed at the left).
  useEffect(() => {
    if (!mounted) return

    const tick = () => {
      if (nowLabelRef.current) {
        nowLabelRef.current.textContent = formatTimeRef.current(Date.now())
      }
      rafRef.current = window.requestAnimationFrame(tick)
    }
    tick()
    return () => {
      window.cancelAnimationFrame(rafRef.current)
    }
  }, [mounted])

  const bars = useMemo(() => {
    if (!mounted) return SILENT_BARS
    return composeFingerprintBars({
      barCount: BOSS_CHECK_WAVE_BAR_COUNT,
      windowStartMs,
      windowEndMs,
      peaks: hasMix ? peaks : [],
      fingerprint,
      alarmDurationMs,
    })
  }, [
    alarmDurationMs,
    fingerprint,
    hasMix,
    mounted,
    peaks,
    windowEndMs,
    windowStartMs,
  ])

  const timeTicks = useMemo(
    () => (mounted ? listFifteenMinuteTicks(windowStartMs, windowEndMs) : []),
    [mounted, windowEndMs, windowStartMs],
  )

  const onPointerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      const el = trackRef.current
      if (!el) return
      const rect = el.getBoundingClientRect()
      if (rect.width <= 0) return
      const x = clamp01((e.clientX - rect.left) / rect.width)
      setHover(
        resolveBossCheckWaveHover({
          x,
          windowStartMs,
          windowEndMs,
          barCount: BOSS_CHECK_WAVE_BAR_COUNT,
          peaks,
        }),
      )
    },
    [peaks, windowEndMs, windowStartMs],
  )

  const onPointerLeave = useCallback(() => {
    setHover(null)
  }, [])

  return (
    <div
      className={cn('flex items-start gap-3 py-1', className)}
      role="group"
      aria-label={peaksLabel}
    >
      <button
        type="button"
        className={cn(
          'flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-primary transition-colors hover:bg-primary/10 sm:h-11 sm:w-11',
          !hasMix && 'opacity-50',
        )}
        disabled={!hasMix}
        aria-label={playing ? stopLabel : playLabel}
        onClick={() => {
          onPlayingChange(!playing)
        }}
      >
        {playing ? (
          <Square className="h-5 w-5 fill-current" />
        ) : (
          <Play className="h-6 w-6 fill-current" />
        )}
      </button>

      <div className="min-w-0 flex-1">
        <div
          ref={trackRef}
          className="relative h-10 w-full cursor-crosshair touch-none sm:h-11"
          onPointerMove={onPointerMove}
          onPointerLeave={onPointerLeave}
          onPointerDown={onPointerMove}
        >
          <div
            className="pointer-events-none flex h-full w-full items-center"
            aria-hidden
          >
            {bars.map((bar, i) => {
              // Quiet floor → equal sides = circle; taller stamps stay pill-shaped.
              const isDot = !bar.isPeak && bar.height <= 0.12
              return (
                <span
                  key={i}
                  className="flex h-full flex-1 items-center justify-center"
                >
                  <span
                    className={cn(
                      'rounded-full',
                      bar.isPeak ? 'bg-primary' : 'bg-border',
                    )}
                    style={
                      isDot
                        ? { width: 6, height: 6 }
                        : {
                            width: 6,
                            height: `${Math.max(14, bar.height * 100)}%`,
                          }
                    }
                  />
                </span>
              )
            })}
          </div>

          {hover ? (
            <div
              className="pointer-events-none absolute inset-y-0 z-20 w-1.5 -translate-x-1/2 rounded-full bg-primary/35 ring-1 ring-primary/70"
              style={{ left: `${hover.x * 100}%` }}
              aria-hidden
            />
          ) : null}
        </div>

        <div className="relative mt-1.5 h-4 w-full font-mono text-[10px] tabular-nums text-muted-foreground sm:text-[11px]">
          {hover ? (
            <span
              className="absolute z-10 -translate-x-1/2 rounded bg-primary px-1.5 py-0.5 text-primary-foreground"
              style={{
                left: `${Math.min(0.92, Math.max(0.08, hover.x)) * 100}%`,
              }}
              suppressHydrationWarning
            >
              {formatTime(hover.atMs)}
            </span>
          ) : (
            <>
              <span
                ref={nowLabelRef}
                className="absolute left-0 text-primary"
                suppressHydrationWarning
              >
                {formatTime(windowStartMs)}
              </span>
              {timeTicks.map((atMs) => {
                const x = clamp01((atMs - windowStartMs) / span)
                // Keep clear of the live "now" label on the left.
                if (x < 0.08) return null
                return (
                  <span
                    key={atMs}
                    className="absolute -translate-x-1/2"
                    style={{ left: `${x * 100}%` }}
                    suppressHydrationWarning
                  >
                    {formatTime(atMs)}
                  </span>
                )
              })}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
