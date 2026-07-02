import { timingSafeEqual } from 'node:crypto'
import { Hono } from 'hono'
import { z } from 'zod'
import { enqueueBazaarAuctionIngest } from '@tibia-true-face/emq-enqueue'
import { getBazaarEnqueueQueue } from '../lib/bazaar-enqueue-queue'

export const internalRoutes = new Hono()

function internalSecretOk(provided: string | undefined): boolean {
  const expected = process.env.INTERNAL_SYNC_SECRET
  if (!expected || !provided) return false
  const a = Buffer.from(expected)
  const b = Buffer.from(provided)
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

const ingestBody = z.object({
  auctionId: z.number().int().positive(),
})

internalRoutes.post('/internal/bazaar/ingest', async (c) => {
  const secret = c.req.header('x-internal-secret')
  if (!internalSecretOk(secret)) {
    return c.json({ error: 'forbidden' }, 403)
  }
  const body = ingestBody.safeParse(await c.req.json())
  if (!body.success) return c.json({ error: body.error.flatten() }, 400)

  try {
    const { auctionId } = body.data
    const q = await getBazaarEnqueueQueue()
    const { jobId } = await enqueueBazaarAuctionIngest(q, auctionId)
    return c.json({ ok: true, queued: true as const, auctionId, jobId })
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'enqueue_failed'
    const status = msg === 'DATABASE_URL is not configured' ? 503 : 422
    return c.json({ error: 'enqueue_failed' }, status)
  }
})

/**
 * Enqueues a parse job for a single auction ahead of scheduled parse jobs
 * (uses {@link tibiaOfficialJobPriority.BAZAAR_PARSE_HIGH}). Intended for on-demand refreshes.
 */
internalRoutes.post('/internal/bazaar/ingest/priority', async (c) => {
  const secret = c.req.header('x-internal-secret')
  if (!internalSecretOk(secret)) {
    return c.json({ error: 'forbidden' }, 403)
  }
  const body = ingestBody.safeParse(await c.req.json())
  if (!body.success) return c.json({ error: body.error.flatten() }, 400)

  try {
    const { auctionId } = body.data
    const q = await getBazaarEnqueueQueue()
    const { jobId } = await enqueueBazaarAuctionIngest(q, auctionId, { highPriority: true })
    return c.json({ ok: true, queued: true as const, auctionId, jobId, priority: 'high' as const })
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'enqueue_failed'
    const status = msg === 'DATABASE_URL is not configured' ? 503 : 422
    return c.json({ error: 'enqueue_failed' }, status)
  }
})
