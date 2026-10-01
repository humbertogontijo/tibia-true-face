import type { JobsOptions, Queue } from 'elephantmq'
import {
  fetchObserverMiniWorldChanges,
  type MiniWorldChangeNotification,
} from 'tibia-observer'
import type { Db } from '@tibia-true-face/db'
import {
  getMiniWorldChangeStateForWorld,
  markObserverConnectionAuthFailed,
  markObserverConnectionOk,
  resolveObserverSourceForWorld,
} from '@tibia-true-face/db'
import {
  miniWorldChangeState,
  type MiniWorldChangeNotificationRow,
} from '@tibia-true-face/db/schema'
import {
  observerTaskIdentifiers,
  observerWorldJobOpts,
  type ObserverMwcWorldJobPayload,
} from '../../observer-queue'
import {
  detectMwcBoot,
  observerMwcBackoffMs,
  type PollMode,
} from '../../observer/mwc-window'
import { workerAppConfig } from '../../emq/config'

function notificationsForWorld(
  all: readonly MiniWorldChangeNotification[],
  worldName: string,
): MiniWorldChangeNotification[] {
  const key = worldName.toLowerCase()
  return all.filter((n) => n.world.toLowerCase() === key)
}

function maxId(items: readonly MiniWorldChangeNotification[]): number {
  let max = 0
  for (const n of items) {
    if (n.notificationId > max) max = n.notificationId
  }
  return max
}

function toRows(
  items: readonly MiniWorldChangeNotification[],
): MiniWorldChangeNotificationRow[] {
  return items
    .map((n) => ({
      notificationId: n.notificationId,
      title: n.title,
      body: n.body,
      ruleIds: n.ruleIds,
    }))
    .sort((a, b) => b.notificationId - a.notificationId)
}

function parsePayload(raw: unknown): ObserverMwcWorldJobPayload | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  const worldName = typeof o.worldName === 'string' ? o.worldName.trim() : ''
  const ssMs = typeof o.ssMs === 'number' ? o.ssMs : Number(o.ssMs)
  if (!worldName || !Number.isFinite(ssMs)) return null
  return { worldName, ssMs }
}

function requeueOpts(delayMs: number): JobsOptions {
  return {
    delay: delayMs,
    attempts: observerWorldJobOpts.maxAttempts,
    backoff: observerWorldJobOpts.backoff,
  }
}

/**
 * Poll MWC for a single world. On pending boot, re-enqueues self with adaptive delay.
 */
export async function runMiniWorldChangeWorldJob(
  db: Db,
  observerQueue: Queue,
  rawPayload: unknown,
): Promise<{
  world: string
  mode: PollMode | 'skipped'
  booted?: boolean
  bootDetectedAt?: string | null
  requeued?: boolean
  delayMs?: number
  skipped?: boolean
  reason?: string
}> {
  const payload = parsePayload(rawPayload)
  if (!payload) {
    return {
      world: '',
      mode: 'skipped',
      skipped: true,
      reason: 'invalid_payload',
    }
  }

  const nowMs = Date.now()
  const ssMs = payload.ssMs
  const hardEndMs = ssMs + workerAppConfig.observer.pollMaxAfterSsMs
  let mode: PollMode = 'outside'
  if (nowMs >= ssMs && nowMs <= hardEndMs) {
    mode = nowMs <= ssMs + 2 * 60 * 60 * 1000 ? 'aggressive' : 'ceiling'
  } else {
    return {
      world: payload.worldName,
      mode: 'outside',
      skipped: true,
      reason: 'outside_ss_window',
    }
  }

  const prev = await getMiniWorldChangeStateForWorld(db, payload.worldName)
  if (prev?.bootDetectedAt != null && prev.bootDetectedAt.getTime() >= ssMs) {
    return {
      world: payload.worldName,
      mode,
      booted: true,
      bootDetectedAt: prev.bootDetectedAt.toISOString(),
      skipped: true,
      reason: 'already_booted',
    }
  }

  const source = await resolveObserverSourceForWorld(db, payload.worldName)
  if (!source) {
    return {
      world: payload.worldName,
      mode,
      skipped: true,
      reason: 'no_connection_for_world',
    }
  }

  let notifications: MiniWorldChangeNotification[]
  try {
    notifications = await fetchObserverMiniWorldChanges({
      bearerToken: source.bearerToken,
    })
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    console.error(
      `[observer-mwc] MiniWorldChanges fetch failed world=${payload.worldName}`,
      err,
    )
    if (/401|403|unauthor/i.test(msg)) {
      await markObserverConnectionAuthFailed(db, source.connectionId, msg)
    }
    throw err
  }

  await markObserverConnectionOk(db, source.connectionId).catch(() => {})

  const observedAt = new Date()
  const worldNotifs = notificationsForWorld(notifications, payload.worldName)
  const maxNotificationId = maxId(worldNotifs)
  const activeTitles = [...new Set(worldNotifs.map((n) => n.title))].sort((a, b) =>
    a.localeCompare(b),
  )
  const rows = toRows(worldNotifs)
  const prevMax = prev?.maxNotificationId ?? 0
  const bootThisCycle =
    prev?.bootDetectedAt != null && prev.bootDetectedAt.getTime() >= ssMs

  let bootDetectedAt = prev?.bootDetectedAt ?? null
  let newlyBooted = false
  if (!bootThisCycle) {
    const detected = detectMwcBoot({
      ssMs,
      minBootAfterSsMs: workerAppConfig.observer.minBootAfterSsMs,
      prevMax,
      previousPollAt: prev?.observedAt,
      maxNotificationId,
      observedAt,
    })
    if (detected) {
      bootDetectedAt = detected
      newlyBooted = true
    }
  }

  await db
    .insert(miniWorldChangeState)
    .values({
      worldName: payload.worldName,
      activeTitles,
      notifications: rows,
      maxNotificationId: Math.max(maxNotificationId, prevMax),
      bootDetectedAt,
      observedAt,
    })
    .onConflictDoUpdate({
      target: [miniWorldChangeState.worldName],
      set: {
        activeTitles,
        notifications: rows,
        maxNotificationId: Math.max(maxNotificationId, prevMax),
        bootDetectedAt,
        observedAt,
      },
    })

  if (newlyBooted) {
    console.log(
      `[observer-mwc] boot detected world=${payload.worldName} at=${bootDetectedAt?.toISOString() ?? 'null'} (SS ${new Date(ssMs).toISOString()})`,
    )
    return {
      world: payload.worldName,
      mode,
      booted: true,
      bootDetectedAt: bootDetectedAt?.toISOString() ?? null,
    }
  }

  if (bootThisCycle) {
    return {
      world: payload.worldName,
      mode,
      booted: true,
      bootDetectedAt: bootDetectedAt?.toISOString() ?? null,
    }
  }

  const delayMs = observerMwcBackoffMs(mode)
  await observerQueue.add(
    observerTaskIdentifiers.MWC_WORLD,
    payload,
    requeueOpts(delayMs),
  )

  if (mode === 'ceiling' && nowMs >= hardEndMs - 30_000) {
    console.warn(
      `[observer-mwc] hard ceiling near; world still pending boot: ${payload.worldName}`,
    )
  }

  return {
    world: payload.worldName,
    mode,
    booted: false,
    requeued: true,
    delayMs,
  }
}
