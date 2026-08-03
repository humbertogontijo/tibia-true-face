import {
  ensureRaidNotificationRules,
  fetchObserverAreaData,
  fetchObserverBoostedCreature,
  fetchObserverExploredAreas,
  fetchObserverRaids,
  fetchObserverStatus,
  listRaidCapableWorlds,
  maximumRaidNotificationRulesFromStatus,
  OBSERVER_MAX_RAID_RULES_DEFAULT,
  type RaidAnnouncementNotification,
} from 'tibia-observer'
import type { Db } from '@tibia-true-face/db'
import {
  assignRaidWorldsForConnection,
  decryptObserverBearer,
  encryptObserverBearer,
  flattenAssignedRaidWorlds,
  listActiveObserverConnections,
  markObserverConnectionAuthFailed,
  markObserverConnectionOk,
  upsertDailyBoosts,
  upsertRaidState,
  type RaidAnnouncementRow,
} from '@tibia-true-face/db'

/** Re-ensure raid rules when older than this. */
const RAID_RULES_STALE_MS = 6 * 60 * 60 * 1000

function sameWorldList(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false
  const keys = new Set(a.map((w) => w.toLowerCase()))
  return b.every((w) => keys.has(w.toLowerCase()))
}

function toAnnouncementRows(
  items: readonly RaidAnnouncementNotification[],
): RaidAnnouncementRow[] {
  return items
    .map((n) => ({
      raidId: String(n.raidId),
      announcementDate: n.announcementDate,
      startDate: n.startDate,
      areaName: n.areaName,
      subareaName: n.subareaName,
      ruleIds: n.ruleIds,
    }))
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
}

function groupRaidsByWorld(
  items: readonly RaidAnnouncementNotification[],
): Map<string, RaidAnnouncementNotification[]> {
  const map = new Map<string, RaidAnnouncementNotification[]>()
  for (const n of items) {
    const key = n.worldName.toLowerCase()
    const cur = map.get(key)
    if (cur) cur.push(n)
    else map.set(key, [n])
  }
  return map
}

function isAuthError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err)
  return /401|403|unauthor/i.test(msg)
}

async function refreshBoostsFromBearer(
  db: Db,
  bearerToken: string,
  label: string,
): Promise<boolean> {
  try {
    const boosts = await fetchObserverBoostedCreature({ bearerToken })
    await upsertDailyBoosts(db, {
      boostedCreatureName: boosts.boostedCreature?.name ?? null,
      boostedCreatureFileName: boosts.boostedCreature?.fileName ?? null,
      boostedBossName: boosts.boostedBoss?.name ?? null,
      boostedBossFileName: boosts.boostedBoss?.fileName ?? null,
    })
    console.log(
      `[observer-raids] boosts refreshed via ${label}: creature=${boosts.boostedCreature?.name ?? '—'} boss=${boosts.boostedBoss?.name ?? '—'}`,
    )
    return true
  } catch (err) {
    console.error(`[observer-raids] boosts fetch failed via ${label}`, err)
    return false
  }
}

/**
 * Assign full-unlock raid worlds, ensure Observer raid rules, poll /Raids,
 * and refresh the global boosted creature/boss singleton.
 */
export async function runObserverRaidsPlanJob(db: Db): Promise<{
  connections: number
  raidWorlds: number
  raidsStored: number
  boostsOk: boolean
  skipped?: boolean
  reason?: string
}> {
  const connections = await listActiveObserverConnections(db)
  if (connections.length === 0) {
    console.warn('[observer-raids] no active community Observer connections')
    return {
      connections: 0,
      raidWorlds: 0,
      raidsStored: 0,
      boostsOk: false,
      skipped: true,
      reason: 'no_connections',
    }
  }

  let maxRules = OBSERVER_MAX_RAID_RULES_DEFAULT
  try {
    const status = await fetchObserverStatus()
    maxRules = maximumRaidNotificationRulesFromStatus(status)
  } catch (err) {
    console.warn(
      '[observer-raids] Status fetch failed; using default max raid rules',
      err,
    )
  }

  let regionIds: number[] | null = null
  let boostsOk = false
  let raidsStored = 0
  const now = Date.now()
  const coveredByAssigned = new Set<string>()

  const ordered = [...connections].sort((a, b) => a.id.localeCompare(b.id))

  for (const conn of ordered) {
    let bearer: string
    try {
      bearer = await decryptObserverBearer(conn.bearerTokenEncrypted)
    } catch (err) {
      console.error(`[observer-raids] decrypt failed conn=${conn.id}`, err)
      continue
    }

    let explored: Awaited<ReturnType<typeof fetchObserverExploredAreas>>
    try {
      if (regionIds == null) {
        const catalog = await fetchObserverAreaData({ bearerToken: bearer })
        regionIds = catalog.map((a) => a.areaId).sort((a, b) => a - b)
      }
      explored = await fetchObserverExploredAreas({ bearerToken: bearer })
    } catch (err) {
      console.error(`[observer-raids] area fetch failed conn=${conn.id}`, err)
      if (isAuthError(err)) {
        await markObserverConnectionAuthFailed(
          db,
          conn.id,
          err instanceof Error ? err.message : String(err),
        )
      }
      continue
    }

    if (!regionIds || regionIds.length === 0) {
      console.warn('[observer-raids] empty area catalog; skip raid assign')
      if (!boostsOk) {
        boostsOk = await refreshBoostsFromBearer(db, bearer, `conn:${conn.id}`)
      }
      continue
    }

    const catalogForCapability = regionIds.map((areaId) => ({
      areaId,
      name: String(areaId),
    }))
    const capableWorlds = listRaidCapableWorlds(explored, catalogForCapability)

    const coveredByOthers = new Set(coveredByAssigned)
    for (const w of conn.raidWorlds) {
      coveredByOthers.delete(w.toLowerCase())
    }

    const assigned = assignRaidWorldsForConnection({
      // Prefer keeping existing capable worlds, then fill gaps.
      capable: [
        ...conn.raidWorlds.filter((w) =>
          capableWorlds.some((c) => c.toLowerCase() === w.toLowerCase()),
        ),
        ...capableWorlds.filter(
          (c) => !conn.raidWorlds.some((w) => w.toLowerCase() === c.toLowerCase()),
        ),
      ],
      coveredByOthers,
      maxSlots: maxRules,
    })

    for (const w of assigned) {
      coveredByAssigned.add(w.toLowerCase())
    }

    const rulesStale =
      conn.raidRulesEnsuredAt == null ||
      now - conn.raidRulesEnsuredAt.getTime() > RAID_RULES_STALE_MS
    const worldsChanged = !sameWorldList(conn.raidWorlds, assigned)

    let workingBearer = bearer

    if (assigned.length > 0 && (worldsChanged || rulesStale)) {
      try {
        const ensured = await ensureRaidNotificationRules({
          bearerToken: workingBearer,
          worlds: assigned,
          regionIds,
          maxRules,
        })
        workingBearer = ensured.bearerToken
        if (ensured.truncated) {
          console.warn(
            `[observer-raids] worlds truncated for conn=${conn.id}: ${ensured.worlds.join(', ')}`,
          )
        }
        try {
          const encrypted = await encryptObserverBearer(workingBearer)
          await markObserverConnectionOk(db, conn.id, {
            raidWorlds: ensured.worlds,
            raidRulesEnsuredAt: new Date(),
            bearerTokenEncrypted: encrypted,
          })
        } catch {
          await markObserverConnectionOk(db, conn.id, {
            raidWorlds: ensured.worlds,
            raidRulesEnsuredAt: new Date(),
          })
        }
      } catch (err) {
        console.error(
          `[observer-raids] ensure raid rules failed conn=${conn.id}`,
          err,
        )
        if (isAuthError(err)) {
          await markObserverConnectionAuthFailed(
            db,
            conn.id,
            err instanceof Error ? err.message : String(err),
          )
          continue
        }
        await markObserverConnectionOk(db, conn.id, {
          raidWorlds: assigned,
          raidRulesEnsuredAt: null,
        })
      }
    } else if (worldsChanged) {
      await markObserverConnectionOk(db, conn.id, {
        raidWorlds: assigned,
        raidRulesEnsuredAt: assigned.length === 0 ? null : conn.raidRulesEnsuredAt,
      })
    }

    if (assigned.length > 0) {
      try {
        const raids = await fetchObserverRaids({ bearerToken: workingBearer })
        const byWorld = groupRaidsByWorld(raids)
        const observedAt = new Date()
        for (const world of assigned) {
          const announcements = toAnnouncementRows(
            byWorld.get(world.toLowerCase()) ?? [],
          )
          await upsertRaidState(db, world, announcements, observedAt)
          raidsStored += announcements.length
        }
      } catch (err) {
        console.error(`[observer-raids] /Raids failed conn=${conn.id}`, err)
        if (isAuthError(err)) {
          await markObserverConnectionAuthFailed(
            db,
            conn.id,
            err instanceof Error ? err.message : String(err),
          )
          continue
        }
      }
    }

    if (!boostsOk) {
      boostsOk = await refreshBoostsFromBearer(db, workingBearer, `conn:${conn.id}`)
      if (boostsOk) {
        await markObserverConnectionOk(db, conn.id)
      }
    }
  }

  const finalConnections = await listActiveObserverConnections(db)
  const raidWorldCount = flattenAssignedRaidWorlds(finalConnections).size

  console.log(
    `[observer-raids] plan connections=${connections.length} raidWorlds=${raidWorldCount} announcements=${raidsStored} boostsOk=${boostsOk}`,
  )

  return {
    connections: connections.length,
    raidWorlds: raidWorldCount,
    raidsStored,
    boostsOk,
  }
}
