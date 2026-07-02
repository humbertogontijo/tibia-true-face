import { getRequestListener } from '@hono/node-server'
import { existsSync } from 'node:fs'
import { createServer } from 'node:http'
import path from 'node:path'
import { app as honoApp } from '@tibia-true-face/api-core/app'
import { resolveNextDevMode } from '@tibia-true-face/core-web-next/next-dev-mode'
import {
  coreWebDir,
  prepareCoreWebNext,
} from '@tibia-true-face/core-web-next/run-next-app'
import { bootstrapWorkers, shutdownWorkers } from '@tibia-true-face/worker/bootstrap'

const databaseUrl = process.env.DATABASE_URL
if (!databaseUrl) {
  throw new Error('DATABASE_URL is required')
}

const dev = resolveNextDevMode()

const runners = await bootstrapWorkers(databaseUrl)
for (const runner of runners) {
  runner.promise.catch((err: unknown) => {
    console.error('[tibia-true-face-worker] elephantmq worker exited with error', err)
    process.exit(1)
  })
}

for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => {
    void Promise.all(runners.map((r) => r.close?.()))
      .then(() => shutdownWorkers())
      .finally(() => process.exit(0))
  })
}

if (process.env.TIBIA_FETCH_PROXY?.trim() && typeof Bun !== 'undefined') {
  console.warn(
    '[fullstack] TIBIA_FETCH_PROXY is set but Bun fullstack cannot use SOCKS proxies; use apps/worker (Node) for Tibia HTTP.',
  )
}

const port = Number(process.env.PORT ?? 3000)
if (!dev) {
  const buildIdPath = path.join(coreWebDir, '.next', 'BUILD_ID')
  if (!existsSync(buildIdPath)) {
    throw new Error(
      '[fullstack] Missing Next production build (.next/BUILD_ID). Run `bun run build:fullstack` before `start`.',
    )
  }
}
const nextHandler = await prepareCoreWebNext(dev)
const apiListener = getRequestListener((request) => honoApp.fetch(request))

createServer((req, res) => {
  const pathOnly = (req.url ?? '/').split('?')[0] ?? '/'
  if (pathOnly === '/api' || pathOnly.startsWith('/api/')) {
    return apiListener(req, res)
  }
  return nextHandler(req, res)
}).listen(port, () => {
  console.log(`Fullstack (${dev ? 'dev' : 'start'}) → http://localhost:${port}`)
})
