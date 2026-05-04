import { Pool } from 'pg'

/**
 * A single `pg.Pool` shared by every elephantmq `Worker` / `Queue` in this process. Without this,
 * each component opens its own pool and can exceed Postgres `max_connections` or starve workers.
 */
export function readWorkerSharedPgPoolMax(): number {
  const v = process.env.WORKER_PG_POOL_MAX
  if (v != null && v !== '') {
    const n = Number(v)
    if (Number.isFinite(n) && n >= 2) return Math.floor(n)
  }
  return 100
}

export function createSharedWorkerPgPool(connectionString: string): Pool {
  return new Pool({
    connectionString,
    max: readWorkerSharedPgPoolMax(),
  })
}
