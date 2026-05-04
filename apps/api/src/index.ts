import { LONG_HTTP_REQUEST_IDLE_TIMEOUT_SECONDS } from '@tibia-true-face/shared'
import { app } from '@tibia-true-face/api-core/app'

const port = Number(process.env.PORT ?? 3001)

export default {
  port,
  fetch: app.fetch,
  idleTimeout: LONG_HTTP_REQUEST_IDLE_TIMEOUT_SECONDS,
}

console.log(`API listening on http://localhost:${port}`)
