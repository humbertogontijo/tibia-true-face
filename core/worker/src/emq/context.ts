import type { createDb } from '@tibia-true-face/db'
import { workerAppConfig } from './config'

export type WorkerJobContext = {
  db: ReturnType<typeof createDb>
  config: typeof workerAppConfig
}
