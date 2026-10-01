import { serverSaveInstantOnBerlinDay } from '@tibia-true-face/shared'
import { workerAppConfig } from '../emq/config'

export const AGGRESSIVE_AFTER_SS_MS = 2 * 60 * 60 * 1000

export type PollMode = 'outside' | 'aggressive' | 'ceiling'

export type WindowState = {
  mode: PollMode
  ssMs: number
  hardEndMs: number
}

export function resolvePollWindow(nowMs: number, maxAfterSsMs: number): WindowState {
  const ssMs = serverSaveInstantOnBerlinDay(nowMs)
  const hardEndMs = ssMs + maxAfterSsMs

  if (nowMs < ssMs || nowMs > hardEndMs) {
    return { mode: 'outside', ssMs, hardEndMs }
  }
  if (nowMs <= ssMs + AGGRESSIVE_AFTER_SS_MS) {
    return { mode: 'aggressive', ssMs, hardEndMs }
  }
  return { mode: 'ceiling', ssMs, hardEndMs }
}

export function resolveCurrentPollWindow(nowMs: number = Date.now()): WindowState {
  return resolvePollWindow(nowMs, workerAppConfig.observer.pollMaxAfterSsMs)
}

/** Adaptive re-enqueue delay for a pending world poll. */
export function observerMwcBackoffMs(mode: Exclude<PollMode, 'outside'>): number {
  if (mode === 'aggressive') {
    return workerAppConfig.observer.backoffAggressiveMs
  }
  return workerAppConfig.observer.backoffCeilingMs
}

/**
 * Boot instant for this SS cycle, or null while still pending.
 *
 * A notification-id rise only counts against a baseline polled in the same cycle:
 * `prevMax` may come from days ago (polling stops once a world boots), so the first
 * in-cycle poll would otherwise "detect" boot seconds after SS while the world is
 * still offline. Rises before `ssMs + minBootAfterSsMs` re-baseline instead.
 */
export function detectMwcBoot(args: {
  ssMs: number
  minBootAfterSsMs: number
  prevMax: number
  previousPollAt: Date | null | undefined
  maxNotificationId: number
  observedAt: Date
}): Date | null {
  const { ssMs, minBootAfterSsMs, prevMax, previousPollAt, maxNotificationId, observedAt } =
    args
  if (maxNotificationId <= prevMax) return null
  if (previousPollAt == null || previousPollAt.getTime() < ssMs) return null
  if (observedAt.getTime() < ssMs + minBootAfterSsMs) return null
  return midpointBootDetectedAt(previousPollAt, observedAt)
}

/** Midpoint estimate between last no-rise poll and first rise observation. */
export function midpointBootDetectedAt(
  previousPollAt: Date | null | undefined,
  observedAt: Date,
): Date {
  if (previousPollAt == null) return observedAt
  const prev = previousPollAt.getTime()
  const next = observedAt.getTime()
  if (!Number.isFinite(prev) || prev >= next) return observedAt
  return new Date(Math.floor((prev + next) / 2))
}
