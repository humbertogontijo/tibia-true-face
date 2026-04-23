import type { JobHelpers } from 'graphile-worker'
import { makeWorkerUtils } from 'graphile-worker'

/**
 * Emulates [Graphile Worker Pro](https://worker.graphile.org/docs/pro/config) crash-recovery
 * knobs on OSS `graphile-worker`: we treat `locked_at` refreshes from {@link touchGraphileJobLock}
 * as the worker “heartbeat”. A sweep runs every `sweepInterval` and force-unlocks workers whose
 * locks are older than `sweepThreshold` (no heartbeat since then).
 *
 * Worst-case time to recover a crashed worker is on the order of
 * `heartbeatInterval + sweepThreshold + sweepInterval` (same idea as Pro docs).
 */

const ENV_HEARTBEAT = 'GRAPHILE_WORKER_HEARTBEAT_INTERVAL'
const ENV_SWEEP_INTERVAL = 'GRAPHILE_WORKER_SWEEP_INTERVAL'
const ENV_SWEEP_THRESHOLD = 'GRAPHILE_WORKER_SWEEP_THRESHOLD'

function readMsEnv(key: string, defaultMs: number, minMs: number): number {
  const v = process.env[key]
  if (v == null || v === '') return defaultMs
  const n = Number(v)
  return Number.isFinite(n) && n >= minMs ? Math.floor(n) : defaultMs
}

/** Pro: `worker.heartbeatInterval` — how often running tasks refresh `locked_at` (heartbeat). Default 1 minute. */
export function graphileWorkerHeartbeatIntervalMs(): number {
  return readMsEnv(ENV_HEARTBEAT, 60_000, 5_000)
}

/** Pro: `worker.sweepInterval` — how often we look for stale locks. Default 3 minutes. */
export function graphileWorkerSweepIntervalMs(): number {
  return readMsEnv(ENV_SWEEP_INTERVAL, 180_000, 10_000)
}

/** Pro: `worker.sweepThreshold` — lock age before a worker is treated as dead (no heartbeat). Default 10 minutes. */
export function graphileWorkerSweepThresholdMs(): number {
  return readMsEnv(ENV_SWEEP_THRESHOLD, 600_000, 15_000)
}

export function graphileSchemaIdent(): string {
  const s = process.env.GRAPHILE_WORKER_SCHEMA ?? 'graphile_worker'
  if (!/^[a-z_][a-z0-9_]*$/i.test(s)) {
    throw new Error(`Invalid GRAPHILE_WORKER_SCHEMA: ${s}`)
  }
  return s
}

/**
 * Refreshes Graphile’s job + queue locks (OSS worker does not do this during `await task()`).
 * This is our stand-in for Pro’s worker heartbeat.
 */
export async function touchGraphileJobLock(helpers: JobHelpers): Promise<void> {
  const schema = graphileSchemaIdent()
  const id = helpers.job.id
  await helpers.query(
    `update ${schema}._private_jobs
     set locked_at = now()
     where id = $1::bigint and locked_by is not null`,
    [id],
  )
  await helpers.query(
    `update ${schema}._private_job_queues q
     set locked_at = now()
     from ${schema}._private_jobs j
     where j.id = $1::bigint and j.job_queue_id is not null and q.id = j.job_queue_id`,
    [id],
  )
}

export function withGraphileLockHeartbeat<T>(
  helpers: JobHelpers,
  run: () => Promise<T>,
): Promise<T> {
  const ms = graphileWorkerHeartbeatIntervalMs()
  let interval: ReturnType<typeof setInterval> | undefined
  const tick = () => {
    touchGraphileJobLock(helpers).catch((e: unknown) => {
      helpers.logger.error(`graphile lock heartbeat failed: ${String(e)}`, {
        error: e,
      })
    })
  }
  tick()
  interval = setInterval(tick, ms)
  return run().finally(() => {
    if (interval) clearInterval(interval)
  })
}

/**
 * Releases locks via `force_unlock_workers` after collecting worker ids whose locks are “stale”:
 * `locked_at` older than {@link graphileWorkerSweepThresholdMs} (no heartbeat since then).
 *
 * `staleLockMs === 0` → treat every current `locked_by` as stale (single-process boot after crash).
 */
export async function sweepStaleGraphileLocks(
  connectionString: string,
  staleLockMs: number,
): Promise<void> {
  if (!Number.isFinite(staleLockMs) || staleLockMs < 0) {
    throw new Error('staleLockMs must be a non-negative finite number')
  }
  const schema = graphileSchemaIdent()
  const utils = await makeWorkerUtils({ connectionString })
  try {
    const workerIds = await utils.withPgClient(async (c) => {
      if (staleLockMs === 0) {
        const { rows } = await c.query(
          `select distinct locked_by as w
           from (
             select locked_by from ${schema}._private_jobs where locked_by is not null
             union
             select locked_by from ${schema}._private_job_queues where locked_by is not null
           ) t`,
        )
        return rows.map((r: { w: string }) => r.w).filter(Boolean)
      }
      const ms = Math.floor(staleLockMs)
      const { rows } = await c.query(
        `select distinct locked_by as w
         from (
           select locked_by from ${schema}._private_jobs
           where locked_by is not null
             and locked_at < now() - ($1::text || ' milliseconds')::interval
           union
           select locked_by from ${schema}._private_job_queues
           where locked_by is not null
             and locked_at < now() - ($1::text || ' milliseconds')::interval
         ) t`,
        [String(ms)],
      )
      return rows.map((r: { w: string }) => r.w).filter(Boolean)
    })
    if (workerIds.length === 0) return
    await utils.forceUnlockWorkers(workerIds)
  } finally {
    await utils.release()
  }
}

export function startGraphileStaleLockSweeper(
  connectionString: string,
): () => void {
  const hb = graphileWorkerHeartbeatIntervalMs()
  const sweepEvery = graphileWorkerSweepIntervalMs()
  const threshold = graphileWorkerSweepThresholdMs()

  if (threshold < hb * 2) {
    console.warn(
      `[api-worker] ${ENV_SWEEP_THRESHOLD} (${threshold}ms) should be well above ${ENV_HEARTBEAT} (${hb}ms) — see Graphile Worker Pro recovery docs`,
    )
  }
  if (sweepEvery < hb) {
    console.warn(
      `[api-worker] ${ENV_SWEEP_INTERVAL} (${sweepEvery}ms) is below ${ENV_HEARTBEAT} (${hb}ms); Pro usually sets sweep ≥ heartbeat`,
    )
  }

  const run = () => {
    sweepStaleGraphileLocks(connectionString, threshold).catch((e: unknown) => {
      console.error('[api-worker] stale lock sweep failed', e)
    })
  }
  run()
  const id = setInterval(run, sweepEvery)
  return () => clearInterval(id)
}
