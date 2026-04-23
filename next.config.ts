import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./src/i18n.ts');

const isDev = process.env.NODE_ENV !== 'production';

// Minimal CSP. The site is server-rendered — no inline scripts needed except
// the ones Next.js injects with its own nonce/hash. `unsafe-inline` on style
// is required by Tailwind-generated utility classes; Next hoists critical CSS
// into <style> tags. Image sources are restricted to self (served via
// /uploads/*) and data: for the odd inlined SVG/favicon.
//
// Dev needs extra allowances: eval-based source maps (`unsafe-eval`) and the
// HMR websocket connection (`ws:` / `wss:`).
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src 'self'${isDev ? ' ws: wss:' : ''}`,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

const securityHeaders = [
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  { key: 'Content-Security-Policy', value: csp },
];

const config: NextConfig = {
  // Bundles a self-contained server into .next/standalone for the Docker runtime stage.
  output: 'standalone',
  async headers() {
    // Scope headers to HTML responses — static assets (/_next/static/*,
    // /_next/image, /uploads/*) don't need CSP or X-Frame-Options.
    return [
      { source: '/((?!_next/static|_next/image|uploads).*)', headers: securityHeaders },
    ];
  },
};

export default withNextIntl(config);
