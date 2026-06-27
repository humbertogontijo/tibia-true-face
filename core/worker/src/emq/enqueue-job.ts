import type { Job, JobsOptions, Queue } from 'elephantmq'

export type EnqueueJobSpec = {
  queueName: string
  runAt?: Date
  jobKey?: string
  /** `replace` — swap delayed row; `keep_last_if_active` — never run polls in parallel. */
  jobKeyMode?: 'replace' | 'preserve_run_at' | 'unsafe_dedupe' | 'keep_last_if_active'
  priority?: number
  maxAttempts?: number
}

export async function enqueueOnQueues(
  queues: Readonly<Record<string, Queue>>,
  name: string,
  payload: object,
  spec: EnqueueJobSpec,
): Promise<Job> {
  const q = queues[spec.queueName]
  if (!q) throw new Error(`unknown queue ${spec.queueName}`)
  const delayMs =
    spec.runAt != null ? Math.max(0, spec.runAt.getTime() - Date.now()) : 0
  const opts: JobsOptions = {
    ...(delayMs > 0 ? { delay: delayMs } : {}),
    ...(spec.priority !== undefined ? { priority: spec.priority } : {}),
    ...(spec.maxAttempts !== undefined ? { attempts: spec.maxAttempts } : {}),
  }
  if (spec.jobKey) {
    if (spec.jobKeyMode === 'replace') {
      opts.deduplication = { id: spec.jobKey, replace: true }
    } else if (spec.jobKeyMode === 'keep_last_if_active') {
      opts.deduplication = { id: spec.jobKey, keepLastIfActive: true }
    } else {
      opts.deduplication = { id: spec.jobKey }
    }
  }
  return q.add(name, payload, opts)
}
