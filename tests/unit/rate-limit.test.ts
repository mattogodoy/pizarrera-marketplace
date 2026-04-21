import { describe, it, expect } from 'vitest';
import { createRateLimiter } from '@/lib/rate-limit';

describe('rate limiter', () => {
  it('allows up to the configured count then blocks', () => {
    const now = { t: 0 };
    const rl = createRateLimiter({ limit: 3, windowMs: 1000, now: () => now.t });
    expect(rl.check('ip1').allowed).toBe(true);
    expect(rl.check('ip1').allowed).toBe(true);
    expect(rl.check('ip1').allowed).toBe(true);
    expect(rl.check('ip1').allowed).toBe(false);
  });

  it('resets after the window expires', () => {
    const now = { t: 0 };
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: () => now.t });
    expect(rl.check('ip2').allowed).toBe(true);
    expect(rl.check('ip2').allowed).toBe(false);
    now.t = 1500;
    expect(rl.check('ip2').allowed).toBe(true);
  });
});
