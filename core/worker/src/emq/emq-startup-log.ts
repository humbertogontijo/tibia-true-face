import type { Queue } from 'elephantmq'
import { readEmqSchema } from '@tibia-true-face/emq-enqueue'

const LOG_PREFIX = '[tibia-true-face-worker]' as const

export function databaseHostForLog(databaseUrl: string): string {
  try {
    return new URL(databaseUrl).host
  } catch {
    return '(invalid_database_url)'
  }
}

/**
 * Logs counts from this process's elephantmq view (schema + pool).
 * If migration/bootstrap ran against a different DATABASE_URL or ELEPHANTMQ_SCHEMA,
 * runnable counts stay at 0 while workers appear healthy.
 */
export async function logEmqRuntimeQueueSnapshot(args: {
  databaseUrl: string
  queues: Readonly<Record<string, Queue>>
}): Promise<void> {
  const schema = readEmqSchema()
  const dbHost = databaseHostForLog(args.databaseUrl)

  const detail: Record<
    string,
    | { error: string }
    | {
        wait: number
        prioritized: number
        delayed: number
        active: number
        completed: number
        failed: number
      }
  > = {}

  let countErrors = 0
  let runnable = 0

  for (const [name, q] of Object.entries(args.queues)) {
    try {
      const c = await q.getJobCounts(
        'wait',
        'prioritized',
        'delayed',
        'active',
        'completed',
        'failed',
      )
      const w = c.wait ?? 0
      const p = c.prioritized ?? 0
      const d = c.delayed ?? 0
      const a = c.active ?? 0
      runnable += w + p + d + a
      detail[name] = {
        wait: w,
        prioritized: p,
        delayed: d,
        active: a,
        completed: c.completed ?? 0,
        failed: c.failed ?? 0,
      }
    } catch (err) {
      countErrors++
      const msg = err instanceof Error ? err.message : String(err)
      detail[name] = { error: msg }
    }
  }

  console.log(
    `${LOG_PREFIX} event=emq_queue_snapshot elephantmq_schema=${schema} db_host=${dbHost} detail=${JSON.stringify(detail)}`,
  )

  if (countErrors > 0) {
    console.warn(
      `${LOG_PREFIX} event=emq_queue_snapshot_warn message=${JSON.stringify(
        `${countErrors} queue(s) failed to read counts (connection/schema/SQL).`,
      )}`,
    )
    return
  }

  const totalCompleted = Object.values(detail).reduce(
    (sum, row) => sum + ('completed' in row ? row.completed : 0),
    0,
  )

  if (runnable === 0 && totalCompleted === 0 && Object.keys(detail).length > 0) {
    console.warn(
      `${LOG_PREFIX} event=emq_queue_snapshot_warn runnable_total=0 ` +
        'No wait/prioritized/delayed/active jobs and no completed history on any queue. If emq-bootstrap ran during deploy, verify this ' +
        'container uses the same DATABASE_URL and ELEPHANTMQ_SCHEMA as the migration step (unset ELEPHANTMQ_SCHEMA defaults to public).',
    )
  }
}
