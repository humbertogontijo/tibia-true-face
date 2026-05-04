import type { Worker } from 'elephantmq'

/** Rejects on worker fatal `error`; resolves when the worker is `closed`. */
export function superviseWorker(worker: Worker): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    worker.once('error', reject)
    worker.once('closed', () => resolve())
  })
}
