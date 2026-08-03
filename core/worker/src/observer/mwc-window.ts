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
