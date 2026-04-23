# La Pizarrera Marketplace

Online marketplace for the La Pizarrera community (~200 neighbours). Self-hosted on a VPS via Docker.

## Local development

Prerequisites: Node 20, Docker.

```bash
cp .env.example .env
# edit .env; at minimum keep the dev DATABASE_URL pointing at localhost
docker compose up -d db           # start Postgres only
npm install
npm run prisma:migrate            # applies migrations to your local DB
BOOTSTRAP_ADMIN_EMAIL=admin@local.dev \
BOOTSTRAP_ADMIN_PASSWORD=changeme12 \
  npm run prisma:seed             # creates the first admin
npm run dev                       # http://localhost:3000
```

Sign in as `admin@local.dev` / `changeme12`. From `/admin/users` you can approve new signups. Approved users can click **Publicar** in the header to create a listing.

### Storage

Uploaded images are written to `./storage/uploads/YYYY/MM/<uuid>.webp` and served back via the `/uploads/...` route. In Docker this directory is bind-mounted to the `uploads` named volume so images survive container rebuilds. Back up the `uploads` volume alongside `postgres-data`.

### Account self-service

- Forgot your password? Visit `/forgot-password`; a reset email with a one-hour link goes out for approved accounts.
- Edit name/phone/address/password at `/account/profile`.
- Delete your account at `/account/delete` (full-page confirmation — soft-delete, listings get hidden).

### Admin queues

- Admin-only — only visible with `is_admin=true`.
- **External services** at `/admin/external-services` (add plumbers, electricians, etc. as curated listings with `source=external`).
- **Suggestions** at `/admin/suggestions` (accept → pre-fills the external-service form; reject with an optional note).
- **Reports** at `/admin/reports` (hide listing, ban owner, or dismiss).
- **Audit log** at `/admin/audit` — read-only, every admin mutation lands here.

### Admin tiers — main admin vs. regular admins

There are two levels of admin:

- **Regular admins** (`is_admin=true`) — approve/reject signups, moderate listings, manage external services, triage suggestions and reports.
- **Main admin** (`is_admin=true` AND `is_main_admin=true`) — can also **promote / demote** other admins. There's exactly one main admin, seeded from the bootstrap step. The main admin can't be demoted through the UI (only via a direct DB edit), so promotion control has a stable root of trust.

To transfer main-admin status: update the row in `users` directly — `UPDATE users SET is_main_admin = true WHERE email = 'new@admin.tld'` and `UPDATE users SET is_main_admin = false WHERE email = 'old@admin.tld'`. The migration backfilled the oldest existing admin as main for pre-existing deployments.

> The email must contain a dot after the `@` (e.g., `admin@local.dev`, not `admin@local`) — the login schema validates a standard `user@host.tld` shape.

> Note: on this machine, Postgres is mapped to port 5433 (5432 was already in use). Update your `.env` `DATABASE_URL` accordingly if you hit a port conflict locally.

## Testing

```bash
npm test            # unit + integration (spins up Postgres via testcontainers)
npm run test:e2e    # playwright smoke (requires dev server)
```

## Deployment

```bash
docker compose build
docker compose up -d
```

The `migrator` service runs `prisma migrate deploy` once on startup; after it exits successfully the `web` service starts. Images are persisted to the `uploads` named volume.

Web is published on **host port 3001** (`http://localhost:3001`) to avoid colliding with other projects on this host. Change the `ports:` block in `docker-compose.yml` if you need a different external port. The container itself still listens on 3000 internally.

### Public URL (for Auth.js redirects & email links)

`.env` carries a local-dev `NEXTAUTH_URL` / `APP_URL` (`http://localhost:3000`). The compose `web` service overrides both with `COMPOSE_PUBLIC_URL`, defaulting to `http://localhost:3001` for local smoke tests. When deploying to a real host, set it before bringing compose up:

```bash
COMPOSE_PUBLIC_URL=https://marketplace.pizarrera.example \
  docker compose up -d
```

Both `NEXTAUTH_URL` (used by Auth.js for redirects and signout landings) and `APP_URL` (used in signup/approval emails) pick up that value. Persist it either by exporting in your shell profile, or by adding `COMPOSE_PUBLIC_URL=...` to a separate `.env.compose` and loading it alongside (`docker compose --env-file .env.compose up -d`).

### Compose-specific overrides — summary

The compose file sets a few values that differ from `.env`:

| Var | `.env` value (local dev) | Compose override |
| --- | --- | --- |
| `DATABASE_URL` | `postgresql://…@localhost:5433/…` | `postgresql://…@db:5432/…` (service name on the compose network) |
| `NEXTAUTH_URL` | `http://localhost:3000` | `${COMPOSE_PUBLIC_URL:-http://localhost:3001}` |
| `APP_URL` | `http://localhost:3000` | `${COMPOSE_PUBLIC_URL:-http://localhost:3001}` |

Everything else (SMTP, `NEXTAUTH_SECRET`, etc.) comes straight from `.env`.

Bootstrap the first admin on a fresh DB. Easiest path is from your dev checkout pointed at the production DB:

```bash
DATABASE_URL=postgresql://pizarrera:pizarrera@your-vps-host:5433/pizarrera \
BOOTSTRAP_ADMIN_EMAIL=you@domain.tld \
BOOTSTRAP_ADMIN_PASSWORD=yourpass \
  npm run prisma:seed
```

(Seeding directly inside the prod container needs `tsx` in the runtime image — not shipped today. Tracked for a later plan.)

## Documentation

- Design spec: `docs/superpowers/specs/2026-04-21-pizarrera-marketplace-design.md`
- Implementation plans: `docs/superpowers/plans/`
