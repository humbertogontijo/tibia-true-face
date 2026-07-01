import {
  BOSS_CHECK_DEFINITIONS,
  bossCheckListHorizonMs,
  nextBossCheckAtMs,
  serverBootAnchorMs,
  type ServerBootTime,
} from '@tibia-true-face/shared'
import {
  bossCheckAlarmId,
  type BossCheckAlarmEvent,
} from './boss-check-alarm-store'

/** How long after a check time we still fire (covers throttled background tabs). */
export const BOSS_CHECK_ALARM_GRACE_MS = 120_000

export function listDueBossCheckAlarms(
  bootTime: ServerBootTime,
  enabledBossIds: ReadonlySet<string>,
  activeQuestSlugs: ReadonlySet<string>,
  nowMs: number,
  graceMs: number = BOSS_CHECK_ALARM_GRACE_MS,
): BossCheckAlarmEvent[] {
  const anchor = serverBootAnchorMs(bootTime, new Date(nowMs))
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

export function listUpcomingBossCheckAlarms(
  bootTime: ServerBootTime,
  enabledBossIds: ReadonlySet<string>,
  activeQuestSlugs: ReadonlySet<string>,
  nowMs: number,
  untilMs: number,
): BossCheckAlarmEvent[] {
  const anchor = serverBootAnchorMs(bootTime, new Date(nowMs))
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
    bossCheckListHorizonMs(new Date(nowMs)),
  )
  return upcoming[0]?.atMs ?? null
}
