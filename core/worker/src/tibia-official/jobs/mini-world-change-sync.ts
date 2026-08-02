import {
  ensureMiniWorldChangeRules,
  fetchObserverMiniWorldChanges,
  parseObserverMwcWorlds,
  type MiniWorldChangeNotification,
} from 'tibia-observer'
import {
  TIBIA_GAME_TIMEZONE,
  serverSaveInstantOnBerlinDay,
  zonedDateParts,
  zonedLocalToUtcMs,
} from '@tibia-true-face/shared'
import type { Db } from '@tibia-true-face/db'
import { getMiniWorldChangeStateForWorld } from '@tibia-true-face/db'
import {
  miniWorldChangeState,
  type MiniWorldChangeNotificationRow,
} from '@tibia-true-face/db/schema'
import { workerAppConfig } from '../../emq/config'
import { ObserverMwcContinueError } from '../../observer/mwc-continue-error'

const AGGRESSIVE_AFTER_SS_MS = 2 * 60 * 60 * 1000

/**
 * TEMP test: set to `{ hour: 13, minute: 45 }` to match OBSERVER_MWC_SS_CRON.
 * Restore to `null` (real 10:00 Berlin SS) after verifying retries.
 */
const TEMP_TEST_WINDOW_START: { hour: number; minute: number } | null = {
  hour: 13,
  minute: 45,
}

type PollMode = 'outside' | 'aggressive' | 'ceiling'

type WindowState = {
  mode: PollMode
  ssMs: number
  hardEndMs: number
}

let ensuredForSsMs = 0
let loggedMissingForSsMs = 0
let warnedMissingEnv = false
let cycleBootedWorlds = new Set<string>()
let cycleSsMs = 0

function observerWindowStartMs(nowMs: number): number {
  if (TEMP_TEST_WINDOW_START) {
    const parts = zonedDateParts(new Date(nowMs), TIBIA_GAME_TIMEZONE)
    return zonedLocalToUtcMs(
      parts,
      TEMP_TEST_WINDOW_START.hour,
      TEMP_TEST_WINDOW_START.minute,
      0,
      TIBIA_GAME_TIMEZONE,
    )
  }
  return serverSaveInstantOnBerlinDay(nowMs)
}

function resolvePollWindow(nowMs: number, maxAfterSsMs: number): WindowState {
  const ssMs = observerWindowStartMs(nowMs)
  const hardEndMs = ssMs + maxAfterSsMs

  if (nowMs < ssMs || nowMs > hardEndMs) {
    return { mode: 'outside', ssMs, hardEndMs }
  }
  if (nowMs <= ssMs + AGGRESSIVE_AFTER_SS_MS) {
    return { mode: 'aggressive', ssMs, hardEndMs }
  }
  return { mode: 'ceiling', ssMs, hardEndMs }
}

function resetCycleIfNeeded(ssMs: number) {
  if (cycleSsMs === ssMs) return
  cycleSsMs = ssMs
  cycleBootedWorlds = new Set()
  loggedMissingForSsMs = 0
}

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

async function ensureRules(bearerToken: string, worlds: string[]): Promise<string> {
  const result = await ensureMiniWorldChangeRules({ bearerToken, worlds })
  if (result.truncated) {
    console.warn(
      `[observer-mwc] OBSERVER_MWC_WORLDS truncated to ${result.worlds.length} (max 5): ${result.worlds.join(', ')}`,
    )
  }
  console.log(
    `[observer-mwc] ensured MWC rules for ${result.worlds.join(', ')} (${result.catalogIds.length} catalog ids)`,
  )
  return result.bearerToken
}

/**
 * Poll Tibia Observer for mini world changes using `OBSERVER_BEARER_TOKEN` /
 * `OBSERVER_MWC_WORLDS`. Driven by the daily SS cron; retries (throw
 * {@link ObserverMwcContinueError}) cover SS → SS+3h until all worlds boot.
 */
export async function runMiniWorldChangeSyncJob(
  db: Db,
): Promise<{
  worlds: number
  observedAt: string
  mode: PollMode | 'skipped'
  booted?: string[]
  skipped?: boolean
  reason?: string
}> {
  const bearerEnv = process.env.OBSERVER_BEARER_TOKEN?.trim() ?? ''
  const worlds = parseObserverMwcWorlds(process.env.OBSERVER_MWC_WORLDS)
  const nowMs = Date.now()
  const maxAfterSsMs = workerAppConfig.observer.pollMaxAfterSsMs
  const window = resolvePollWindow(nowMs, maxAfterSsMs)
  resetCycleIfNeeded(window.ssMs)

  if (!bearerEnv) {
    if (!warnedMissingEnv) {
      console.warn('[observer-mwc] OBSERVER_BEARER_TOKEN missing; skipping sync')
      warnedMissingEnv = true
    }
    return {
      worlds: 0,
      observedAt: new Date(nowMs).toISOString(),
      mode: 'skipped',
      skipped: true,
      reason: 'missing_token',
    }
  }
  if (worlds.length === 0) {
    if (!warnedMissingEnv) {
      console.warn('[observer-mwc] OBSERVER_MWC_WORLDS missing/empty; skipping sync')
      warnedMissingEnv = true
    }
    return {
      worlds: 0,
      observedAt: new Date(nowMs).toISOString(),
      mode: 'skipped',
      skipped: true,
      reason: 'missing_worlds',
    }
  }
  warnedMissingEnv = false

  if (window.mode === 'outside') {
    return {
      worlds: 0,
      observedAt: new Date(nowMs).toISOString(),
      mode: 'outside',
      skipped: true,
      reason: 'outside_ss_window',
    }
  }

  if (cycleBootedWorlds.size >= worlds.length) {
    return {
      worlds: cycleBootedWorlds.size,
      observedAt: new Date(nowMs).toISOString(),
      mode: window.mode,
      booted: [...cycleBootedWorlds],
      skipped: true,
      reason: 'all_worlds_booted',
    }
  }

  let bearerToken = bearerEnv

  if (ensuredForSsMs !== window.ssMs) {
    try {
      bearerToken = await ensureRules(bearerToken, worlds)
      ensuredForSsMs = window.ssMs
    } catch (err) {
      // Do not abort the SS→boot poll — env bearer may still fetch notifications
      // even when Account/Login / rule ensure fails (Cloudflare, stale session, …).
      console.error(
        '[observer-mwc] ensure rules failed; continuing poll with OBSERVER_BEARER_TOKEN',
        err,
      )
      ensuredForSsMs = window.ssMs
    }
  }

  let notifications: MiniWorldChangeNotification[]
  try {
    notifications = await fetchObserverMiniWorldChanges({ bearerToken })
  } catch (err) {
    console.error('[observer-mwc] MiniWorldChanges fetch failed', err)
    throw err
  }
  const observedAt = new Date()
  let updated = 0
  const newlyBooted: string[] = []

  for (const worldName of worlds) {
    const worldNotifs = notificationsForWorld(notifications, worldName)
    const maxNotificationId = maxId(worldNotifs)
    const activeTitles = [...new Set(worldNotifs.map((n) => n.title))].sort((a, b) =>
      a.localeCompare(b),
    )
    const rows = toRows(worldNotifs)
    const prev = await getMiniWorldChangeStateForWorld(db, worldName)
    const prevMax = prev?.maxNotificationId ?? 0
    const isNewer = maxNotificationId > prevMax
    const bootThisCycle =
      prev?.bootDetectedAt != null && prev.bootDetectedAt.getTime() >= window.ssMs

    let bootDetectedAt = prev?.bootDetectedAt ?? null
    if (isNewer && !bootThisCycle) {
      bootDetectedAt = observedAt
      newlyBooted.push(worldName)
      cycleBootedWorlds.add(worldName)
    } else if (bootThisCycle) {
      cycleBootedWorlds.add(worldName)
    }

    await db
      .insert(miniWorldChangeState)
      .values({
        worldName,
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
    updated += 1
  }

  if (newlyBooted.length > 0) {
    console.log(
      `[observer-mwc] boot detected (${new Date(window.ssMs).toISOString()} SS): ${newlyBooted.join(', ')}`,
    )
  }

  if (
    window.mode === 'ceiling' &&
    cycleBootedWorlds.size < worlds.length &&
    nowMs >= window.hardEndMs - 30_000 &&
    loggedMissingForSsMs !== window.ssMs
  ) {
    const missing = worlds.filter((w) => !cycleBootedWorlds.has(w))
    console.warn(
      `[observer-mwc] hard ceiling near; worlds still missing newer notificationId: ${missing.join(', ')}`,
    )
    loggedMissingForSsMs = window.ssMs
  }

  if (cycleBootedWorlds.size >= worlds.length) {
    return {
      worlds: updated,
      observedAt: observedAt.toISOString(),
      mode: window.mode,
      booted: [...cycleBootedWorlds],
    }
  }

  const pending = worlds.filter((w) => !cycleBootedWorlds.has(w))
  throw new ObserverMwcContinueError({
    booted: [...cycleBootedWorlds],
    pending,
    mode: window.mode,
  })
}
