import { LONG_HTTP_REQUEST_IDLE_TIMEOUT_SECONDS } from '@tibiagram/shared'
import { app } from './app'
import { startGraphileWorker } from './worker/runner'

const port = Number(process.env.PORT ?? 3001)
const databaseUrl = process.env.DATABASE_URL
if (!databaseUrl) {
  throw new Error('DATABASE_URL is required')
}

void startGraphileWorker(databaseUrl).then((runner) => {
  runner.promise.catch((err: unknown) => {
    console.error('[api-worker] graphile-worker exited with error', err)
    process.exit(1)
  })
})

export default {
  port,
  fetch: app.fetch,
  idleTimeout: LONG_HTTP_REQUEST_IDLE_TIMEOUT_SECONDS,
}

console.log(`API listening on http://localhost:${port}`)
