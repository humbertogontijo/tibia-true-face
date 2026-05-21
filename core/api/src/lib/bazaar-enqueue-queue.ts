import { Queue } from 'elephantmq'
import { Pool } from 'pg'
import {
  tibiaOfficialQueueName,
  emqConnectionOpts,
} from '@tibia-true-face/emq-enqueue'

/** Shared `pg` pool for elephantmq enqueue (same DB as app Drizzle pool). */
let enqueuePool: Pool | undefined

let enqueueQueueReady: Promise<Queue> | undefined

/** Lazily built `tibia_official` elephantmq producer queue for internal ingest routes. */
export async function getBazaarEnqueueQueue(): Promise<Queue> {
  const url = process.env.DATABASE_URL
  if (!url) {
    throw new Error('DATABASE_URL is not configured')
  }
  if (!enqueuePool) {
    enqueuePool = new Pool({ connectionString: url, max: 5 })
  }
  if (!enqueueQueueReady) {
    const q = new Queue(tibiaOfficialQueueName, emqConnectionOpts(enqueuePool))
    enqueueQueueReady = q.waitUntilReady().then(() => q)
  }
  return enqueueQueueReady
}
