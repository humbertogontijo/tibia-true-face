import type { createDb } from '@tibia-true-face/db'
import { workerAppConfig } from './config'
import type { EnqueueJobFunction } from './enqueue-job'

export type WorkerJobContext = {
  db: ReturnType<typeof createDb>
  config: typeof workerAppConfig
  addJob: EnqueueJobFunction
}
