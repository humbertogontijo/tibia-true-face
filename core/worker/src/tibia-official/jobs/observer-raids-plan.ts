import {
  ensureRaidNotificationRules,
  fetchObserverAreaData,
  fetchObserverBoostedCreature,
  fetchObserverExploredAreas,
  fetchObserverRaids,
  fetchObserverStatus,
  listRaidUnlockCoverage,
  maximumRaidNotificationRulesFromStatus,
  OBSERVER_MAX_RAID_RULES_DEFAULT,
  type ExploredAreaData,
  type RaidAnnouncementNotification,
} from 'tibia-observer'
import type { Db } from '@tibia-true-face/db'
import {
  decryptObserverBearer,
  encryptObserverBearer,
  flattenAssignedRaidWorlds,
  listActiveObserverConnections,
  markObserverConnectionAuthFailed,
  markObserverConnectionOk,
  planRaidAssignments,
  upsertDailyBoosts,
  upsertRaidState,
  type ObserverConnectionRow,
  type RaidAnnouncementRow,
  type RaidWorldAssignment,
  type RaidWorldCandidate,
} from '@tibia-true-face/db'

/** Re-ensure raid rules when older than this. */
const RAID_RULES_STALE_MS = 6 * 60 * 60 * 1000

function sameWorldList(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false
  const keys = new Set(a.map((w) => w.toLowerCase()))
  return b.every((w) => keys.has(w.toLowerCase()))
}

function sameAssignments(
  prevWorlds: readonly string[],
  next: readonly RaidWorldAssignment[],
): boolean {
  // Previous plan only stored world names — region sets rechecked via rulesStale.
  return sameWorldList(
    prevWorlds,
    next.map((a) => a.worldName),
  )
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

function mergeAnnouncementRows(
  batches: readonly RaidAnnouncementRow[][],
): RaidAnnouncementRow[] {
  const byId = new Map<string, RaidAnnouncementRow>()
  for (const batch of batches) {
    for (const row of batch) {
      const prev = byId.get(row.raidId)
      if (!prev) {
        byId.set(row.raidId, row)
        continue
      }
      // Prefer the row with more rule ids / longer area names (last write normally identical).
      if ((row.ruleIds?.length ?? 0) >= (prev.ruleIds?.length ?? 0)) {
        byId.set(row.raidId, row)
      }
    }
  }
  return [...byId.values()].sort((a, b) => a.startDate.localeCompare(b.startDate))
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

function candidatesFromExplored(args: {
  connectionId: string
  mwcWorlds: readonly string[]
  explored: readonly ExploredAreaData[]
  catalogIds: readonly number[]
}): RaidWorldCandidate[] {
  const catalog = new Set(args.catalogIds)
  const mwc = new Set(args.mwcWorlds.map((w) => w.toLowerCase()))
  const coverage = listRaidUnlockCoverage(
    args.explored,
    args.catalogIds.map((areaId) => ({ areaId, name: String(areaId) })),
  )
  const out: RaidWorldCandidate[] = []
  for (const c of coverage) {
    if (c.unlocked <= 0) continue
    const entry = args.explored.find(
      (e) => e.world.trim().toLowerCase() === c.world.toLowerCase(),
    )
    const ids = [
      ...new Set(
        (entry?.exploredAreas ?? [])
          .map((a) => a.areaId)
          .filter((id) => catalog.has(id)),
      ),
    ].sort((a, b) => a - b)
    if (ids.length === 0) continue
    out.push({
      connectionId: args.connectionId,
      worldName: c.world,
      exploredRegionIds: ids,
      preferred: mwc.has(c.world.toLowerCase()),
    })
  }
  return out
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

type ConnContext = {
  conn: ObserverConnectionRow
  bearer: string
  candidates: RaidWorldCandidate[]
}

/**
 * Assign raid worlds across community accounts: prefer the richest explorers,
 * allow multi-account co-cover of the same world by complementary areas,
 * ensure per-world region rules, merge /Raids, refresh boosts.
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

  let catalogRegionIds: number[] | null = null
  let boostsOk = false
  const now = Date.now()
  const contexts: ConnContext[] = []

  for (const conn of [...connections].sort((a, b) => a.id.localeCompare(b.id))) {
    let bearer: string
    try {
      bearer = await decryptObserverBearer(conn.bearerTokenEncrypted)
    } catch (err) {
      console.error(`[observer-raids] decrypt failed conn=${conn.id}`, err)
      continue
    }

    try {
      if (catalogRegionIds == null) {
        const catalog = await fetchObserverAreaData({ bearerToken: bearer })
        catalogRegionIds = catalog.map((a) => a.areaId).sort((a, b) => a - b)
      }
      const explored = await fetchObserverExploredAreas({ bearerToken: bearer })
      if (!catalogRegionIds || catalogRegionIds.length === 0) {
        console.warn('[observer-raids] empty area catalog; skip raid assign')
        if (!boostsOk) {
          boostsOk = await refreshBoostsFromBearer(db, bearer, `conn:${conn.id}`)
        }
        continue
      }
      const candidates = candidatesFromExplored({
        connectionId: conn.id,
        mwcWorlds: conn.worlds,
        explored,
        catalogIds: catalogRegionIds,
      })
      const summary = candidates
        .slice()
        .sort((a, b) => b.exploredRegionIds.length - a.exploredRegionIds.length)
        .slice(0, 8)
        .map((c) => `${c.worldName}:${c.exploredRegionIds.length}/${catalogRegionIds!.length}`)
        .join(', ')
      console.log(
        `[observer-raids] conn=${conn.id} catalogAreas=${catalogRegionIds.length} exploredWorlds=${candidates.length} mwc=[${conn.worlds.join(', ') || '—'}] top=[${summary || '—'}]`,
      )
      contexts.push({ conn, bearer, candidates })
    } catch (err) {
      console.error(`[observer-raids] area fetch failed conn=${conn.id}`, err)
      if (isAuthError(err)) {
        await markObserverConnectionAuthFailed(
          db,
          conn.id,
          err instanceof Error ? err.message : String(err),
        )
      }
    }
  }

  if (catalogRegionIds == null || catalogRegionIds.length === 0) {
    console.warn('[observer-raids] no catalog; nothing to assign')
    return {
      connections: connections.length,
      raidWorlds: 0,
      raidsStored: 0,
      boostsOk,
      skipped: true,
      reason: 'empty_catalog',
    }
  }

  const plan = planRaidAssignments({
    catalogRegionIds,
    candidates: contexts.flatMap((c) => c.candidates),
    maxRulesPerConnection: maxRules,
  })

  for (const cov of plan.worldCoverage.values()) {
    if (!cov.complete) {
      console.log(
        `[observer-raids] partial world=${cov.worldName} covered=${cov.coveredRegionIds.length}/${catalogRegionIds.length}`,
      )
    } else {
      console.log(
        `[observer-raids] complete world=${cov.worldName} areas=${catalogRegionIds.length}`,
      )
    }
  }

  /** Merged raid announcements by world key (lower). */
  const raidsByWorld = new Map<
    string,
    { worldName: string; batches: RaidAnnouncementRow[][] }
  >()

  for (const ctx of contexts) {
    const assigned = plan.byConnection.get(ctx.conn.id) ?? []
    const assignedWorlds = assigned.map((a) => a.worldName)
    const rulesStale =
      ctx.conn.raidRulesEnsuredAt == null ||
      now - ctx.conn.raidRulesEnsuredAt.getTime() > RAID_RULES_STALE_MS
    const worldsChanged = !sameAssignments(ctx.conn.raidWorlds, assigned)

    let workingBearer = ctx.bearer

    if (assigned.length > 0 && (worldsChanged || rulesStale)) {
      try {
        const ensured = await ensureRaidNotificationRules({
          bearerToken: workingBearer,
          worldRules: assigned.map((a) => ({
            world: a.worldName,
            regionIds: a.regionIds,
          })),
          maxRules,
        })
        workingBearer = ensured.bearerToken
        if (ensured.truncated) {
          console.warn(
            `[observer-raids] worlds truncated for conn=${ctx.conn.id}: ${ensured.worlds.join(', ')}`,
          )
        }
        try {
          const encrypted = await encryptObserverBearer(workingBearer)
          await markObserverConnectionOk(db, ctx.conn.id, {
            raidWorlds: ensured.worlds,
            raidRulesEnsuredAt: new Date(),
            bearerTokenEncrypted: encrypted,
          })
        } catch {
          await markObserverConnectionOk(db, ctx.conn.id, {
            raidWorlds: ensured.worlds,
            raidRulesEnsuredAt: new Date(),
          })
        }
      } catch (err) {
        console.error(
          `[observer-raids] ensure raid rules failed conn=${ctx.conn.id}`,
          err,
        )
        if (isAuthError(err)) {
          await markObserverConnectionAuthFailed(
            db,
            ctx.conn.id,
            err instanceof Error ? err.message : String(err),
          )
          continue
        }
        await markObserverConnectionOk(db, ctx.conn.id, {
          raidWorlds: assignedWorlds,
          raidRulesEnsuredAt: null,
        })
      }
    } else if (worldsChanged) {
      await markObserverConnectionOk(db, ctx.conn.id, {
        raidWorlds: assignedWorlds,
        raidRulesEnsuredAt:
          assignedWorlds.length === 0 ? null : ctx.conn.raidRulesEnsuredAt,
      })
    } else if (assigned.length === 0 && ctx.conn.raidWorlds.length > 0) {
      await markObserverConnectionOk(db, ctx.conn.id, {
        raidWorlds: [],
        raidRulesEnsuredAt: null,
      })
    }

    if (assigned.length > 0) {
      console.log(
        `[observer-raids] assigned conn=${ctx.conn.id} worlds=${assigned
          .map((a) => `${a.worldName}(${a.regionIds.length})`)
          .join(', ')}`,
      )
      try {
        const raids = await fetchObserverRaids({ bearerToken: workingBearer })
        const byWorld = groupRaidsByWorld(raids)
        for (const a of assigned) {
          const key = a.worldName.toLowerCase()
          const rows = toAnnouncementRows(byWorld.get(key) ?? [])
          const cur = raidsByWorld.get(key)
          if (cur) cur.batches.push(rows)
          else
            raidsByWorld.set(key, {
              worldName: a.worldName,
              batches: [rows],
            })
        }
      } catch (err) {
        console.error(`[observer-raids] /Raids failed conn=${ctx.conn.id}`, err)
        if (isAuthError(err)) {
          await markObserverConnectionAuthFailed(
            db,
            ctx.conn.id,
            err instanceof Error ? err.message : String(err),
          )
          continue
        }
      }
    }

    if (!boostsOk) {
      boostsOk = await refreshBoostsFromBearer(
        db,
        workingBearer,
        `conn:${ctx.conn.id}`,
      )
      if (boostsOk) {
        await markObserverConnectionOk(db, ctx.conn.id)
      }
    }
  }

  let raidsStored = 0
  const observedAt = new Date()
  for (const { worldName, batches } of raidsByWorld.values()) {
    const merged = mergeAnnouncementRows(batches)
    await upsertRaidState(db, worldName, merged, observedAt)
    raidsStored += merged.length
  }

  // Clear stale worlds no longer tracked by anyone.
  // (Keep previous announcements if world still assigned; orphaned rows stay readable.)

  const finalConnections = await listActiveObserverConnections(db)
  const raidWorldCount = flattenAssignedRaidWorlds(finalConnections).size

  console.log(
    `[observer-raids] plan connections=${connections.length} raidWorlds=${raidWorldCount} announcements=${raidsStored} boostsOk=${boostsOk} multiAccountAssignments=${plan.assignments.length}`,
  )

  return {
    connections: connections.length,
    raidWorlds: raidWorldCount,
    raidsStored,
    boostsOk,
  }
}
