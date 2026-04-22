type Options = { limit: number; windowMs: number; now?: () => number };

export function createRateLimiter({ limit, windowMs, now = Date.now }: Options) {
  const buckets = new Map<string, { count: number; resetAt: number }>();

  return {
    check(key: string): { allowed: boolean; retryAfterMs: number } {
      const t = now();
      const b = buckets.get(key);
      if (!b || b.resetAt <= t) {
        buckets.set(key, { count: 1, resetAt: t + windowMs });
        return { allowed: true, retryAfterMs: 0 };
      }
      if (b.count < limit) {
        b.count += 1;
        return { allowed: true, retryAfterMs: 0 };
      }
      return { allowed: false, retryAfterMs: b.resetAt - t };
    },
  };
}

export const limiters = {
  signup: createRateLimiter({ limit: 3, windowMs: 60 * 60 * 1000 }),
  login: createRateLimiter({ limit: 5, windowMs: 5 * 60 * 1000 }),
  passwordReset: createRateLimiter({ limit: 3, windowMs: 60 * 60 * 1000 }),
  suggestion: createRateLimiter({ limit: 5, windowMs: 60 * 60 * 1000 }),
  createListing: createRateLimiter({ limit: 20, windowMs: 60 * 60 * 1000 }),
  upload: createRateLimiter({ limit: 100, windowMs: 60 * 60 * 1000 }),
};
