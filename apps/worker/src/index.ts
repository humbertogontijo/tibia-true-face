import { bootstrapWorkers, shutdownWorkers } from '@tibia-true-face/worker/bootstrap'

const databaseUrl = process.env.DATABASE_URL
if (!databaseUrl) {
  throw new Error('DATABASE_URL is required')
}

let runners: Awaited<ReturnType<typeof bootstrapWorkers>> = []

async function shutdown() {
  await Promise.all(runners.map((r) => r.close?.()))
  await shutdownWorkers()
}

void bootstrapWorkers(databaseUrl).then((started) => {
  runners = started
  for (const runner of runners) {
    runner.promise.catch((err: unknown) => {
      console.error('[tibia-true-face-worker] elephantmq worker exited with error', err)
      process.exit(1)
    })
  }
  console.log('[tibia-true-face-worker] consumers started')
})

for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => {
    void shutdown().finally(() => process.exit(0))
  })
}
