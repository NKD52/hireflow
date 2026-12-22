export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  limit: number;
  resetAt: number;
  retryAfterSeconds: number;
}

const MAX_STORE_KEYS = 5000;
const store = new Map<string, number[]>();

function pruneStore(now: number, windowMs: number): void {
  if (store.size <= MAX_STORE_KEYS) {
    return;
  }

  const cutoff = now - windowMs;
  for (const [k, timestamps] of store.entries()) {
    const active = timestamps.filter((ts) => ts > cutoff);
    if (active.length === 0) {
      store.delete(k);
    } else {
      store.set(k, active);
    }
  }
}

/**
 * In-memory sliding-window rate limiter.
 * Counts requests within `(now - windowMs, now]` for the given key.
 */
export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  now: number = Date.now(),
): RateLimitResult {
  pruneStore(now, windowMs);

  const cutoff = now - windowMs;
  const existing = store.get(key) ?? [];
  const active = existing.filter((ts) => ts > cutoff);

  if (active.length >= limit) {
    store.set(key, active);
    const oldest = active[0];
    const resetAt = oldest + windowMs;
    const retryAfterSeconds = Math.max(1, Math.ceil((resetAt - now) / 1000));
    return {
      allowed: false,
      remaining: 0,
      limit,
      resetAt,
      retryAfterSeconds,
    };
  }

  active.push(now);
  store.set(key, active);

  const resetAt = active[0] + windowMs;
  return {
    allowed: true,
    remaining: Math.max(0, limit - active.length),
    limit,
    resetAt,
    retryAfterSeconds: 0,
  };
}

export function resetRateLimitStore(): void {
  store.clear();
}
