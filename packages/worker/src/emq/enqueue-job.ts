import type { Job, JobsOptions, Queue } from 'elephantmq'

export type EnqueueJobSpec = {
  queueName: string
  runAt?: Date
  jobKey?: string
  jobKeyMode?: 'replace' | 'preserve_run_at' | 'unsafe_dedupe'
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
    } else {
      opts.deduplication = { id: spec.jobKey }
    }
  }
  return q.add(name, payload, opts)
}

export type EnqueueJobFunction = (
  name: string,
  payload: unknown,
  spec?: EnqueueJobSpec,
) => Promise<Job>

export function createEnqueueJob(
  queues: Readonly<Record<string, Queue>>,
): EnqueueJobFunction {
  return (name, payload, spec) => {
    if (!spec?.queueName) {
      throw new Error('enqueue: queueName is required')
    }
    const data =
      payload !== undefined &&
      payload !== null &&
      typeof payload === 'object' &&
      !Array.isArray(payload)
        ? (payload as object)
        : { payload }
    return enqueueOnQueues(queues, name, data, spec)
  }
}
