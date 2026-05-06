import { RateLimitError, type Job } from 'elephantmq'

const LOG_PREFIX = '[tibia-true-face-worker]' as const

export type WorkerPoolId =
  | 'tibia-official'
  | 'aggregation'
  | 'tibia-data'
  | 'tibia-wiki'

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  if (typeof error === 'string') return error
  try {
    return JSON.stringify(error)
  } catch {
    return String(error)
  }
}

type WorkerStartExtra = Record<string, string | number | boolean | undefined>

/**
 * One line when a worker pool comes up.
 */
export function logWorkerStart(args: {
  worker: WorkerPoolId
  queue: string
  concurrency: number
  tasks: string
  extra?: WorkerStartExtra
}): void {
  const parts = [
    LOG_PREFIX,
    'event=worker_start',
    `worker=${args.worker}`,
    `queue=${args.queue}`,
    `concurrency=${String(args.concurrency)}`,
    `tasks=${args.tasks}`,
  ]
  if (args.extra) {
    for (const [k, v] of Object.entries(args.extra)) {
      if (v === undefined) continue
      const s = String(v)
      if (s.includes(' ') || s.includes('=')) {
        parts.push(`${k}=${JSON.stringify(s)}`)
      } else {
        parts.push(`${k}=${s}`)
      }
    }
  }
  console.log(parts.join(' '))
}

/**
 * When a job handler begins (after the worker has claimed the job).
 */
export function logJobStart(args: {
  worker: WorkerPoolId
  task: string
  jobId: string | number | bigint
}): void {
  console.log(
    `${LOG_PREFIX} event=job_start worker=${args.worker} task=${args.task} job_id=${String(args.jobId)}`,
  )
}

const MAX_JOB_RESULT_LEN = 2000

function serializeJobResult(value: unknown): string {
  if (value === undefined) {
    return JSON.stringify({ ok: true })
  }
  if (value === null) {
    return 'null'
  }
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value)
  }
  try {
    const s = JSON.stringify(value)
    if (s.length <= MAX_JOB_RESULT_LEN) return s
    return `${s.slice(0, MAX_JOB_RESULT_LEN)}…(truncated)`
  } catch {
    return String(value)
  }
}

/**
 * After a job handler finishes successfully.
 */
export function logJobResult(args: {
  worker: WorkerPoolId
  task: string
  jobId: string | number | bigint
  result: unknown
}): void {
  const line = `${LOG_PREFIX} event=job_result worker=${args.worker} task=${args.task} job_id=${String(args.jobId)} result=${serializeJobResult(args.result)}`
  console.log(line)
}

/**
 * When a job handler throws. Re-throw is up to the caller; this is for consistent observability.
 */
export function logJobError(args: {
  worker: WorkerPoolId
  task: string
  jobId: string | number | bigint
  error: unknown
}): void {
  const msg = errorMessage(args.error)
  const line = `${LOG_PREFIX} event=job_error worker=${args.worker} task=${args.task} job_id=${String(args.jobId)} message=${msg}`
  console.error(line)
  if (args.error instanceof Error && args.error.stack) {
    console.error(args.error.stack)
  }
}

/**
 * Bazaar poll soft-failed a guard (job still completes with `{ enqueued: 0, skip }`).
 * Logs the underlying error so operators see e.g. HTTP status vs parse failure.
 */
export function logBazaarPollGuardFailure(args: {
  skip: string
  phase: string
  error: unknown
}): void {
  const msg = errorMessage(args.error)
  const encoded =
    msg.includes(' ') || msg.includes('=') ? JSON.stringify(msg) : msg
  console.error(
    `${LOG_PREFIX} event=poll_guard_error skip=${args.skip} phase=${args.phase} message=${encoded}`,
  )
  if (args.error instanceof Error && args.error.stack) {
    console.error(args.error.stack)
  }
}

type WrapOptions = {
  /** Runs after `logJobError` and before the error is rethrown. */
  afterJobError?: (error: unknown) => void
}

type MinimalJobForLog = Pick<Job, 'id' | 'name'>

/**
 * Log job start, run work, on success `job_result` (serializes the return value; `undefined` → `{ok:true}`), on failure `job_error` then rethrow.
 */
export async function withJobLogs(
  worker: WorkerPoolId,
  task: string,
  emqJob: MinimalJobForLog,
  work: () => Promise<unknown>,
  options?: WrapOptions,
): Promise<void> {
  const jobId = emqJob.id
  logJobStart({ worker, task, jobId })
  try {
    const out = await work()
    logJobResult({ worker, task, jobId, result: out })
  } catch (error) {
    if (error instanceof RateLimitError) {
      console.warn(
        `${LOG_PREFIX} event=job_rate_limit worker=${worker} task=${task} job_id=${String(jobId)}`,
      )
      throw error
    }
    logJobError({ worker, task, jobId, error })
    options?.afterJobError?.(error)
    throw error
  }
}
