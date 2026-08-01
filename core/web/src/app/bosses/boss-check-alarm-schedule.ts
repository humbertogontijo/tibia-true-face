import {
  BOSS_CHECK_DEFINITIONS,
  bossCheckListHorizonMs,
  nextBossCheckAtMs,
  serverBootAnchorMs,
  type ServerBootTime,
} from '@tibia-true-face/shared'
import { browserTimeZone } from '@/lib/browser-time-zone'
import {
  bossCheckAlarmId,
  type BossCheckAlarmEvent,
} from './boss-check-alarm-store'

/** How long after a check time we still fire (covers throttled background tabs). */
export const BOSS_CHECK_ALARM_GRACE_MS = 120_000

/** Max catch-up window when tab wakes (actual window is time spent hidden, capped here). */
export const BOSS_CHECK_ALARM_CATCHUP_GRACE_MS = 30 * 60_000

function bootAnchorMs(bootTime: ServerBootTime, nowMs: number): number {
  return serverBootAnchorMs(bootTime, new Date(nowMs), browserTimeZone())
}

function collectDueForGrace(
  bootTime: ServerBootTime,
  enabledBossIds: ReadonlySet<string>,
  activeQuestSlugs: ReadonlySet<string>,
  nowMs: number,
  graceMs: number,
): BossCheckAlarmEvent[] {
  const anchor = bootAnchorMs(bootTime, nowMs)
  const due: BossCheckAlarmEvent[] = []

  for (const def of BOSS_CHECK_DEFINITIONS) {
    if (!enabledBossIds.has(def.id)) continue
    if (def.requiresQuestSlug && !activeQuestSlugs.has(def.requiresQuestSlug)) continue

    const intervalMs = def.intervalMinutes * 60_000
    const nextAt = nextBossCheckAtMs(anchor, def, nowMs)
    const atMs = nextAt > nowMs ? nextAt - intervalMs : nextAt

    if (nowMs >= atMs && nowMs - atMs <= graceMs) {
      due.push({
        id: bossCheckAlarmId(def.id, atMs),
        bossId: def.id,
        bossName: def.name,
        atMs,
      })
    }
  }

  return due
}

export function listDueBossCheckAlarms(
  bootTime: ServerBootTime,
  enabledBossIds: ReadonlySet<string>,
  activeQuestSlugs: ReadonlySet<string>,
  nowMs: number,
  graceMs: number = BOSS_CHECK_ALARM_GRACE_MS,
): BossCheckAlarmEvent[] {
  return collectDueForGrace(
    bootTime,
    enabledBossIds,
    activeQuestSlugs,
    nowMs,
    graceMs,
  )
}

export function listUpcomingBossCheckAlarms(
  bootTime: ServerBootTime,
  enabledBossIds: ReadonlySet<string>,
  activeQuestSlugs: ReadonlySet<string>,
  nowMs: number,
  untilMs: number,
): BossCheckAlarmEvent[] {
  const anchor = bootAnchorMs(bootTime, nowMs)
  const upcoming: BossCheckAlarmEvent[] = []

  for (const def of BOSS_CHECK_DEFINITIONS) {
    if (!enabledBossIds.has(def.id)) continue
    if (def.requiresQuestSlug && !activeQuestSlugs.has(def.requiresQuestSlug)) continue

    const intervalMs = def.intervalMinutes * 60_000
    let atMs = nextBossCheckAtMs(anchor, def, nowMs)
    if (atMs <= nowMs) {
      atMs += intervalMs
    }

    while (atMs <= untilMs) {
      upcoming.push({
        id: bossCheckAlarmId(def.id, atMs),
        bossId: def.id,
        bossName: def.name,
        atMs,
      })
      atMs += intervalMs
    }
  }

  return upcoming.sort((a, b) => a.atMs - b.atMs)
}

/**
 * Upcoming checks through {@link untilMs}.
 * When {@link catchUpFromMs} is set (tab wake), also includes at most one past
 * check per boss that fell due while backgrounded (from a small pre-hide grace
 * through {@link nowMs}), capped by {@link BOSS_CHECK_ALARM_CATCHUP_GRACE_MS}.
 */
export function listSchedulableBossCheckAlarms(
  bootTime: ServerBootTime,
  enabledBossIds: ReadonlySet<string>,
  activeQuestSlugs: ReadonlySet<string>,
  nowMs: number,
  untilMs: number,
  catchUpFromMs: number | null = null,
): BossCheckAlarmEvent[] {
  const anchor = bootAnchorMs(bootTime, nowMs)
  const schedulable: BossCheckAlarmEvent[] = []

  const catchUpStartMs =
    catchUpFromMs == null
      ? null
      : Math.max(
          nowMs - BOSS_CHECK_ALARM_CATCHUP_GRACE_MS,
          catchUpFromMs - BOSS_CHECK_ALARM_GRACE_MS,
        )

  for (const def of BOSS_CHECK_DEFINITIONS) {
    if (!enabledBossIds.has(def.id)) continue
    if (def.requiresQuestSlug && !activeQuestSlugs.has(def.requiresQuestSlug)) continue

    const intervalMs = def.intervalMinutes * 60_000
    const walkFromMs = catchUpStartMs ?? nowMs
    let atMs = nextBossCheckAtMs(anchor, def, walkFromMs)
    if (atMs <= walkFromMs) {
      atMs += intervalMs
    }

    // Ascending walk: last past hit in the wake window is the one to catch up.
    let catchUp: BossCheckAlarmEvent | null = null
    while (atMs <= untilMs) {
      if (atMs > nowMs) {
        schedulable.push({
          id: bossCheckAlarmId(def.id, atMs),
          bossId: def.id,
          bossName: def.name,
          atMs,
        })
      } else if (catchUpStartMs != null && atMs >= catchUpStartMs) {
        catchUp = {
          id: bossCheckAlarmId(def.id, atMs),
          bossId: def.id,
          bossName: def.name,
          atMs,
        }
      }
      atMs += intervalMs
    }
    if (catchUp) schedulable.push(catchUp)
  }

  return schedulable.sort((a, b) => a.atMs - b.atMs)
}

export function nextBossCheckAlarmAtMs(
  bootTime: ServerBootTime,
  enabledBossIds: ReadonlySet<string>,
  activeQuestSlugs: ReadonlySet<string>,
  nowMs: number,
): number | null {
  const upcoming = listUpcomingBossCheckAlarms(
    bootTime,
    enabledBossIds,
    activeQuestSlugs,
    nowMs,
    bossCheckListHorizonMs(new Date(nowMs), browserTimeZone()),
  )
  return upcoming[0]?.atMs ?? null
}
