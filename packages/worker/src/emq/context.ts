import type { createDb } from '@tibia-true-face/db'
import type { bazaarWorkerConfig } from './config'
import type { EnqueueJobFunction } from './enqueue-job'

export type WorkerJobContext = {
  db: ReturnType<typeof createDb>
  config: typeof bazaarWorkerConfig
  addJob: EnqueueJobFunction
}
