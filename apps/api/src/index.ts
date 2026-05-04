import { LONG_HTTP_REQUEST_IDLE_TIMEOUT_SECONDS } from '@tibia-true-face/shared'
import { app } from './app'
import { bootstrapWorkers } from '@tibia-true-face/worker/bootstrap'

const port = Number(process.env.PORT ?? 3001)
const databaseUrl = process.env.DATABASE_URL
if (!databaseUrl) {
  throw new Error('DATABASE_URL is required')
}

void bootstrapWorkers(databaseUrl).then((runners) => {
  for (const runner of runners) {
    runner.promise.catch((err: unknown) => {
      console.error('[tibia-true-face-worker] elephantmq worker exited with error', err)
      process.exit(1)
    })
  }
})

export default {
  port,
  fetch: app.fetch,
  idleTimeout: LONG_HTTP_REQUEST_IDLE_TIMEOUT_SECONDS,
}

console.log(`API listening on http://localhost:${port}`)
