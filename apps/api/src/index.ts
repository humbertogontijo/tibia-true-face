import { LONG_HTTP_REQUEST_IDLE_TIMEOUT_SECONDS } from '@tibiagram/shared'
import { app } from './app'
import { startAllGraphileWorkers } from './workers/start-graphile'

const port = Number(process.env.PORT ?? 3001)
const databaseUrl = process.env.DATABASE_URL
if (!databaseUrl) {
  throw new Error('DATABASE_URL is required')
}

void startAllGraphileWorkers(databaseUrl).then((runners) => {
  for (const runner of runners) {
    runner.promise.catch((err: unknown) => {
      console.error('[api-worker] graphile-worker pool exited with error', err)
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
