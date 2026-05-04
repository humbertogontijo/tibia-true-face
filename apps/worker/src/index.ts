import { bootstrapWorkers } from '@tibia-true-face/worker/bootstrap'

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
  console.log('[tibia-true-face-worker] consumers started')
})
