import type { QueueBaseOptions } from 'elephantmq'
import type { Pool } from 'pg'

export function readEmqSchema(): string {
  const s = process.env.ELEPHANTMQ_SCHEMA ?? 'public'
  if (!/^[a-z_][a-z0-9_]*$/i.test(s)) {
    throw new Error(`Invalid ELEPHANTMQ_SCHEMA: ${s}`)
  }
  return s
}

/** Shared options for {@link import('elephantmq').Queue} / {@link import('elephantmq').Worker} using an app pool. */
export function emqConnectionOpts(
  pool: Pool,
  overrides: Partial<QueueBaseOptions> = {},
): QueueBaseOptions {
  return {
    connection: pool,
    schema: readEmqSchema(),
    skipMigrations: true,
    ...overrides,
  }
}
