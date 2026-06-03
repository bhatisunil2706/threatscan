/**
 * In-memory rate limiter.
 * Uses a sliding window per IP address.
 * Safe for single-instance deployments (Docker single container).
 * For multi-instance: replace store with Redis.
 */

type WindowEntry = { count: number; resetAt: number }

const store = new Map<string, WindowEntry>()

// Clean up expired entries every 5 minutes to avoid memory leak
setInterval(() => {
  const now = Date.now()
  for (const [key, entry] of store.entries()) {
    if (entry.resetAt < now) store.delete(key)
  }
}, 5 * 60 * 1000)

export type RateLimitOptions = {
  /** Max requests per window */
  limit: number
  /** Window duration in milliseconds */
  windowMs: number
}

export type RateLimitResult = {
  allowed: boolean
  remaining: number
  resetAt: number
}

export function rateLimit(
  identifier: string,
  opts: RateLimitOptions
): RateLimitResult {
  const now = Date.now()
  const key = identifier
  const existing = store.get(key)

  if (!existing || existing.resetAt < now) {
    // New window
    const resetAt = now + opts.windowMs
    store.set(key, { count: 1, resetAt })
    return { allowed: true, remaining: opts.limit - 1, resetAt }
  }

  existing.count++
  const remaining = Math.max(0, opts.limit - existing.count)
  return {
    allowed: existing.count <= opts.limit,
    remaining,
    resetAt: existing.resetAt,
  }
}

/** Extract a best-effort client IP from a Next.js request */
export function getClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for")
  if (forwarded) return forwarded.split(",")[0].trim()
  return req.headers.get("x-real-ip") ?? "unknown"
}
