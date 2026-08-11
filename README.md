# La Pizarrera Marketplace

Spanish-only online marketplace for the ~200 neighbours of the La Pizarrera community. Listings for products and services, plus admin-curated external professionals (plumbers, electricians, etc.). Self-hosted on a VPS via Docker.

Built for seniors-first UX: large tap targets, plainspoken Castilian tú-form, no dark mode, no marketing noise. Design context lives in [`.impeccable.md`](./.impeccable.md).

## Stack

- **Next.js 16** (App Router, Turbopack) + React 19
- **Auth.js v5 beta** (Credentials provider, JWT sessions)
- **Prisma 5** + PostgreSQL 16
- **next-intl v4** (single locale: es)
- **Tailwind v4** (CSS-first, see `src/app/globals.css`)
- **sharp** image pipeline (→ WebP, resized, EXIF-stripped, per-uploader path)
- **Vitest** (unit + integration via testcontainers) + **Playwright** (e2e)
- Self-contained Docker build (`output: 'standalone'`)

## Setup from scratch

### Prerequisites

- Node 20+
- Docker + Docker Compose
- OpenSSL (for generating the auth secret)

### 1. Clone and install

```bash
git clone <this repo>
cd pizarrera-marketplace
npm install
```

### 2. Environment

```bash
cp .env.example .env
```

Edit `.env`:

- **`NEXTAUTH_SECRET`** — generate with `openssl rand -base64 32` and paste the output.
- **`SMTP_*`** — point at any provider (Resend, SES, Postmark, Mailgun…). For local-only testing, you can leave the placeholders; password reset and approval notifications will fail silently. Mailpit works well for dev.
- **`DATABASE_URL`** — already set to `localhost:5433` for host-side dev. Compose will override it to `db:5432` when running inside containers.

### 3. Start Postgres

```bash
docker compose up -d db
```

The db service exposes 5432 → **host port 5433** to avoid colliding with any system Postgres you might already have.

### 4. Apply migrations

```bash
npx prisma migrate deploy
```

There's a single init migration plus one index migration. The schema includes: users (with main-admin tier and avatar), listings (member + external), listing images, password reset tokens, provider suggestions, reports, and admin audit log.

### 5. Seed the first admin

```bash
BOOTSTRAP_ADMIN_EMAIL=admin@local.dev \
BOOTSTRAP_ADMIN_PASSWORD=changeme12 \
  npm run prisma:seed
```

The first admin seeded into an empty DB is automatically promoted to **main admin** (the only tier that can promote/demote other admins). If an admin already exists, the new one comes in as a regular admin.

> The email must match a `user@host.tld` shape — `admin@local` (no TLD) will be rejected by the login schema. Use a dotted domain.

### 6. Run the dev server

```bash
npm run dev    # http://localhost:3000
```

Sign in as `admin@local.dev` / `changeme12`. Change the password immediately under `/account/profile` → "Cambiar contraseña".

## Features by area

### Neighbours can
- **Sign up** at `/signup` (pending until an admin approves).
- **Reset password** at `/forgot-password` (one-hour token via email).
- **Edit profile** at `/account/profile` — name, phone, address, avatar, password.
- **Delete account** at `/account/delete` (soft-delete: status flips to `deleted`, email anonymised, listings hidden, reset tokens burned).
- **Publish a listing** via the header **Publicar** button — products (title, price or "gratis", up to 5 photos, category) or services (no price, up to 3 optional photos).
- **Mark a product sold** from `/account` — it comes off the public board immediately, and can be republished from the same page if that was a mistake.
- **Browse** at `/`, `/products`, `/services` with filter chips (kind, category, sort, only-free) and a search box.
- **View a listing** at `/listing/:id` — contact info is only shown to logged-in neighbours.
- **Report** a listing they think is inappropriate. One unresolved report per user per listing.
- **Suggest a professional** at `/suggest-provider` — admins review and optionally turn it into a curated external service.

### Admins can
Main sidebar at `/admin`:
- **`/admin`** — compact dashboard showing pending users, pending suggestions, open reports, etc. Non-zero counts are highlighted in the primary colour.
- **`/admin/users`** — approve / reject signups, promote / demote (main admin only), set a password for a non-admin user if they can't reset it themselves, delete accounts (soft).
- **`/admin/listings`** — browse every listing regardless of state, filter by active / sold / hidden. Open any listing to get the admin toolbar (edit, hide/unhide, delete).
- **`/admin/external-services`** — create and edit externally-curated service listings.
- **`/admin/suggestions`** — accept (pre-fills the external-service form) or reject neighbour-submitted pro suggestions.
- **`/admin/reports`** — hide listing / ban owner / dismiss report.
- **`/admin/audit`** — read-only history of every admin mutation, with snapshots.

Red badges in the sidebar surface non-zero counts for users, suggestions, and reports.

### Admin tiers
- **Regular admin** — everything above except promoting admins.
- **Main admin** — the one account that can promote or demote other admins. Exactly one per deployment. Can't be demoted via the UI — only with a direct DB edit, to keep a stable root of trust.

To transfer main-admin status:
```sql
UPDATE users SET is_main_admin = true  WHERE email = 'new@admin.tld';
UPDATE users SET is_main_admin = false WHERE email = 'old@admin.tld';
```

## Storage

Uploaded images go to `./storage/uploads/YYYY/MM/<userId>/<uuid>.webp` and are served back through the `/uploads/:path*` route (file streaming, long-lived immutable cache). Sharp resizes to 1600px on the long edge, re-encodes as WebP q=80, and the uploader's `userId` is embedded in the path so server actions can verify ownership.

In compose, the directory is bind-mounted to the `uploads` named volume — back it up alongside `postgres-data`.

## Testing

Vitest is split into two projects; the top-level command runs both.

```bash
npm test                                  # unit + integration
npx vitest run --project unit             # just unit (fast, no containers)
npx vitest run --project integration      # just integration (testcontainers)
npm run test:e2e                          # Playwright, needs dev server running
```

Integration tests spin up a throwaway Postgres via testcontainers. Unit tests run fully in-process.

## Deployment (Docker Compose)

```bash
docker compose build
COMPOSE_PUBLIC_URL=https://marketplace.example.com docker compose up -d
```

The compose file runs three services:

1. **`db`** — Postgres 16. Volume: `postgres-data`.
2. **`migrator`** — runs `prisma migrate deploy` once at startup, exits.
3. **`web`** — the Next.js app. Waits for `migrator` to finish, then starts. Port 3001 on the host by default (container still listens on 3000 internally — change `ports:` in `docker-compose.yml` to customise).

### `COMPOSE_PUBLIC_URL`

`.env` holds local-dev values for `NEXTAUTH_URL` and `APP_URL`. The compose file overrides both to `${COMPOSE_PUBLIC_URL:-http://localhost:3001}`, so the app's Auth.js redirects and email links point at the public host:

```bash
COMPOSE_PUBLIC_URL=https://marketplace.pizarrera.example \
  docker compose up -d
```

Persist with `export COMPOSE_PUBLIC_URL=…` in your shell profile, or via `docker compose --env-file .env.compose up -d`.

### Compose overrides — summary

| Var | `.env` (local dev) | Compose override |
| --- | --- | --- |
| `DATABASE_URL` | `postgresql://…@localhost:5433/…` | `postgresql://…@db:5432/…` |
| `NEXTAUTH_URL` | `http://localhost:3000` | `${COMPOSE_PUBLIC_URL:-http://localhost:3001}` |
| `APP_URL` | `http://localhost:3000` | `${COMPOSE_PUBLIC_URL:-http://localhost:3001}` |

Everything else (SMTP, `NEXTAUTH_SECRET`) comes straight from `.env`.

### Bootstrapping the first admin in production

The production `web` image does not ship `tsx`, so `npm run prisma:seed` can't run inside the container. Two practical options:

**A. Seed from your dev checkout against the production DB:**
```bash
DATABASE_URL=postgresql://pizarrera:<pwd>@your-vps-host:5433/pizarrera \
BOOTSTRAP_ADMIN_EMAIL=you@domain.tld \
BOOTSTRAP_ADMIN_PASSWORD=yourpass \
  npm run prisma:seed
```

**B. Sign up normally and flip the flags via SQL:**
```sql
UPDATE users
SET is_admin = true, is_main_admin = true, status = 'approved', approved_at = NOW()
WHERE email = 'you@domain.tld';
```

## Security posture

- JWT sessions (Credentials provider can't use DB sessions). Revoked sessions short-circuit in the `auth.ts` session callback — a deleted or demoted user loses access on the next request regardless of token freshness.
- Per-IP rate limits on login, signup, password reset, listing creation, suggestion/report creation, and uploads (in-memory token buckets; fine for a single-container deployment).
- Image uploads: MIME check → sharp magic-byte re-parse → forced re-encode to WebP. EXIF stripped as a side effect of re-encoding. Uploader id embedded in the path and verified by every listing/avatar mutation.
- Email enumeration resistance: `/forgot-password` returns the same message for known and unknown emails; login errors distinguish pending/rejected/deleted only after a failed sign-in via a follow-up `checkLoginStatusAction`.
- Admin actions flow through `withAudit()` — every mutation writes an `admin_actions` row with a JSON snapshot in the same transaction.
- Security headers (CSP, HSTS, X-Content-Type-Options, X-Frame-Options, Referrer-Policy, Permissions-Policy) set in `next.config.ts`. Dev mode relaxes CSP to permit HMR websockets and eval-based source maps.

## Documentation

- Design context for all future changes: [`.impeccable.md`](./.impeccable.md)
- Original design spec: [`docs/superpowers/specs/2026-04-21-pizarrera-marketplace-design.md`](./docs/superpowers/specs/2026-04-21-pizarrera-marketplace-design.md)
- Implementation plans (foundation → listings → self-service → admin queues): [`docs/superpowers/plans/`](./docs/superpowers/plans/)
- Plan review follow-ups: [`docs/superpowers/followups/`](./docs/superpowers/followups/)
