import type { NextFunction, Request, Response } from 'express'

type Bucket = { count: number; resetAt: number }

const stores = new Set<Map<string, Bucket>>()

/**
 * Small fixed-window limiter kept in process memory. It is a first line of defence for the auth endpoints that send
 * email or check codes; the hard per-account limits (attempts per code, sends per hour) live in MongoDB and therefore
 * hold across instances. Behind a reverse proxy set TRUST_PROXY so `req.ip` is the client address.
 */
export function rateLimit(options: {
  name: string
  windowMs: number
  max: number
  key: (req: Request) => string | undefined
  message?: string
}) {
  const buckets = new Map<string, Bucket>()
  stores.add(buckets)
  let lastSweep = Date.now()

  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now()
    if (now - lastSweep > options.windowMs) {
      for (const [key, bucket] of buckets) if (bucket.resetAt <= now) buckets.delete(key)
      lastSweep = now
    }

    const id = options.key(req)
    if (!id) return next()
    const key = `${options.name}:${id}`
    let bucket = buckets.get(key)
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + options.windowMs }
      buckets.set(key, bucket)
    }
    bucket.count += 1
    if (bucket.count > options.max) {
      const retryAfterSeconds = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000))
      res.setHeader('Retry-After', String(retryAfterSeconds))
      return res.status(429).json({
        message: options.message ?? 'Shumë kërkesa. Provo përsëri më vonë',
        code: 'RATE_LIMITED',
        retryAfterSeconds,
      })
    }
    next()
  }
}

export function clientIp(req: Request) {
  return req.ip || req.socket?.remoteAddress || 'unknown'
}

/** Test hook. */
export function resetRateLimits() {
  for (const store of stores) store.clear()
}
