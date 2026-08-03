import type { JobsOptions, Queue } from 'elephantmq'
import { ensureMiniWorldChangeRules } from 'tibia-observer'
import type { Db } from '@tibia-true-face/db'
import {
  decryptObserverBearer,
  encryptObserverBearer,
  getMiniWorldChangeStateForWorld,
  listActiveObserverConnections,
  markObserverConnectionAuthFailed,
  markObserverConnectionOk,
  type ObserverConnectionRow,
} from '@tibia-true-face/db'
import {
  observerMwcWorldJobId,
  observerTaskIdentifiers,
  observerWorldJobOpts,
  type ObserverMwcWorldJobPayload,
} from '../../observer-queue'
import { resolveCurrentPollWindow } from '../../observer/mwc-window'

async function ensureRulesForBearer(
  bearerToken: string,
  worlds: string[],
  label: string,
): Promise<string> {
  try {
    const result = await ensureMiniWorldChangeRules({ bearerToken, worlds })
    if (result.truncated) {
      console.warn(
        `[observer-mwc] worlds truncated for ${label}: ${result.worlds.join(', ')}`,
      )
    }
    console.log(
      `[observer-mwc] ensured MWC rules for ${label}: ${result.worlds.join(', ')} (${result.catalogIds.length} catalog ids)`,
    )
    return result.bearerToken
  } catch (err) {
    console.error(
      `[observer-mwc] ensure rules failed for ${label}; continuing with existing bearer`,
      err,
    )
    return bearerToken
  }
}

function worldJobEnqueueOpts(payload: ObserverMwcWorldJobPayload): JobsOptions {
  return {
    jobId: observerMwcWorldJobId(payload.worldName, payload.ssMs),
    attempts: observerWorldJobOpts.maxAttempts,
    backoff: observerWorldJobOpts.backoff,
  }
}

function collectCandidateWorlds(connections: ObserverConnectionRow[]): string[] {
  const map = new Map<string, string>()
  for (const c of connections) {
    for (const w of c.worlds) {
      const key = w.toLowerCase()
      if (!map.has(key)) map.set(key, w)
    }
  }
  return [...map.values()].sort((a, b) => a.localeCompare(b))
}

/**
 * SS orchestrator: ensure Observer rules for active community connections,
 * then enqueue one per-world poll job per pending world.
 */
export async function runMiniWorldChangePlanJob(
  db: Db,
  observerQueue: Queue,
): Promise<{
  mode: string
  skipped?: boolean
  reason?: string
  enqueued?: number
  pendingWorlds?: string[]
  coveredWorlds?: number
}> {
  const nowMs = Date.now()
  const window = resolveCurrentPollWindow(nowMs)

  if (window.mode === 'outside') {
    return {
      mode: 'outside',
      skipped: true,
      reason: 'outside_ss_window',
    }
  }

  const connections = await listActiveObserverConnections(db)

  if (connections.length === 0) {
    console.warn('[observer-mwc] no active community Observer connections')
    return {
      mode: window.mode,
      skipped: true,
      reason: 'no_connections',
      coveredWorlds: 0,
    }
  }

  for (const conn of connections) {
    if (conn.worlds.length === 0) continue
    if (conn.rulesEnsuredForSsMs != null && conn.rulesEnsuredForSsMs === window.ssMs) {
      continue
    }
    try {
      let bearer = await decryptObserverBearer(conn.bearerTokenEncrypted)
      bearer = await ensureRulesForBearer(bearer, conn.worlds, `conn:${conn.id}`)
      try {
        const encrypted = await encryptObserverBearer(bearer)
        await markObserverConnectionOk(db, conn.id, {
          rulesEnsuredForSsMs: window.ssMs,
          bearerTokenEncrypted: encrypted,
        })
      } catch {
        await markObserverConnectionOk(db, conn.id, {
          rulesEnsuredForSsMs: window.ssMs,
        })
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      console.error(`[observer-mwc] connection ${conn.id} failed during plan`, err)
      await markObserverConnectionAuthFailed(db, conn.id, msg)
    }
  }

  const activeConnections = await listActiveObserverConnections(db)
  const candidateWorlds = collectCandidateWorlds(activeConnections)
  const pending: string[] = []
  for (const worldName of candidateWorlds) {
    const prev = await getMiniWorldChangeStateForWorld(db, worldName)
    const booted =
      prev?.bootDetectedAt != null && prev.bootDetectedAt.getTime() >= window.ssMs
    if (!booted) pending.push(worldName)
  }

  let enqueued = 0
  for (const worldName of pending) {
    const payload: ObserverMwcWorldJobPayload = {
      worldName,
      ssMs: window.ssMs,
    }
    await observerQueue.add(
      observerTaskIdentifiers.MWC_WORLD,
      payload,
      worldJobEnqueueOpts(payload),
    )
    enqueued += 1
  }

  console.log(
    `[observer-mwc] plan mode=${window.mode} covered=${candidateWorlds.length} pending=${pending.length} enqueued=${enqueued}`,
  )

  return {
    mode: window.mode,
    enqueued,
    pendingWorlds: pending,
    coveredWorlds: candidateWorlds.length,
  }
}
