// Single source of truth for extracting a client IP. Works against both the
// `Headers` web-standard instance (server actions, route handlers) and the
// `ReadonlyHeaders` returned by next/headers — both expose a `.get()` with
// the same signature.
type HeaderGetter = { get(name: string): string | null };

export function getClientIp(h: HeaderGetter): string {
  const forwarded = h.get('x-forwarded-for');
  if (forwarded) {
    // `x-forwarded-for` may chain proxies: "client, proxy1, proxy2". The
    // client is the first entry.
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  // Guard against a misconfigured proxy sending an empty `x-real-ip:` —
  // otherwise every such request would share the same rate-limit bucket.
  const real = h.get('x-real-ip')?.trim();
  return real || 'unknown';
}
