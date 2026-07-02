import type { Context, Next } from 'hono'

type Bucket = { count: number; resetAt: number }

const buckets = new Map<string, Bucket>()

function clientKey(c: Context): string {
  const forwarded = c.req.header('x-forwarded-for')?.split(',')[0]?.trim()
  return forwarded || c.req.header('x-real-ip') || 'local'
}

/**
 * Simple in-memory sliding-window rate limiter (per IP + optional key suffix).
 */
export function rateLimit(options: {
  windowMs: number
  max: number
  keySuffix?: string
}) {
  return async (c: Context, next: Next) => {
    const key = `${clientKey(c)}:${options.keySuffix ?? c.req.path}`
    const now = Date.now()
    let bucket = buckets.get(key)
    if (!bucket || now >= bucket.resetAt) {
      bucket = { count: 0, resetAt: now + options.windowMs }
      buckets.set(key, bucket)
    }
    bucket.count += 1
    if (bucket.count > options.max) {
      return c.json({ error: 'rate_limited' }, 429)
    }
    return next()
  }
}

/** Periodic cleanup so the bucket map does not grow without bound. */
if (typeof setInterval !== 'undefined') {
  setInterval(() => {
    const now = Date.now()
    for (const [key, bucket] of buckets) {
      if (now >= bucket.resetAt) buckets.delete(key)
    }
  }, 60_000).unref?.()
}
