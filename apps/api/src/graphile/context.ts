import type { AddJobFunction } from 'graphile-worker'
import type { createDb } from '@tibiagram/db'
import type { bazaarWorkerConfig } from './config'

export type BazaarWorkerCtx = {
  db: ReturnType<typeof createDb>
  config: typeof bazaarWorkerConfig
  addJob: AddJobFunction
}
