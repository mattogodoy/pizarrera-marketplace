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
BOOTSTRAP_ADMIN_EMAIL=admin@local \
BOOTSTRAP_ADMIN_PASSWORD=changeme12 \
  npm run prisma:seed             # creates the first admin
npm run dev                       # http://localhost:3000
```

Sign in as `admin@local` / `changeme12`. From `/admin/users` you can approve new signups.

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

Bootstrap the first admin on a fresh DB:

```bash
docker compose exec web \
  sh -c 'BOOTSTRAP_ADMIN_EMAIL=you@domain.tld BOOTSTRAP_ADMIN_PASSWORD=yourpass npm run prisma:seed'
```

## Documentation

- Design spec: `docs/superpowers/specs/2026-04-21-pizarrera-marketplace-design.md`
- Implementation plans: `docs/superpowers/plans/`
