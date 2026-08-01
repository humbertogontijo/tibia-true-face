import type { Worker } from 'elephantmq'

function isNonFatalWorkerError(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err)
  // elephantmq LockManager emits `error` when a renew races a completed/stalled job.
  // That must not tear down the whole fullstack process.
  return message.startsWith('could not renew lock for job')
}

/** Rejects on worker fatal `error`; resolves when the worker is `closed`. */
export function superviseWorker(worker: Worker): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    worker.on('error', (err: Error) => {
      if (isNonFatalWorkerError(err)) {
        console.warn(
          '[tibia-true-face-worker] event=emq_lock_renew_failed non_fatal=1 detail=%s',
          err.message,
        )
        return
      }
      reject(err)
    })
    worker.once('closed', () => resolve())
  })
}
