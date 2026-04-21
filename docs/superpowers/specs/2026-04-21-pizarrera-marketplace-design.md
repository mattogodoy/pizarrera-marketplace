# La Pizarrera Marketplace — Design Spec

**Date:** 2026-04-21
**Status:** Approved for planning
**Scope:** Single implementation plan (greenfield project).

## Summary

An online marketplace for the ~200 neighbours of La Pizarrera. Two core features:

1. **Products for sale or giveaway** — neighbours list items they no longer need (title, photos, description, price or "free").
2. **Services directory** — personal services offered by neighbours, plus a curated list of external providers (gardener, electrician, etc.).

Hard constraints driving the design:
- Users are mostly seniors — **simplicity is the primary quality attribute**.
- Self-hosted on the user's VPS via **Docker**.
- **Spanish-only UI**, but code, URLs, and data all in English. Structure ready for additional locales.
- Account creation must be easy yet keep out bad actors.

## Guiding principles

- **Monolith first.** One Next.js app, one container, one database. No premature splits.
- **English in code, Spanish in copy.** Every user-facing string flows through `next-intl`.
- **Contact off-platform.** Listings expose the seller's contact info (phone/email and optionally address). No in-app messaging, no in-app payments.
- **Help as first-class UX.** Every non-obvious field gets an inline hint in plain Spanish. Nothing the user can do should feel mysterious.
- **Admin owns trust.** Signups require admin approval. Admin has full control over all publications. Every admin mutation is audited.
- **Boringly safe.** Common-case security only — bcrypt, DB-backed sessions, light per-IP rate limits, no CAPTCHA (seniors hate them).

## Architecture

```
┌─────────────────────┐     ┌──────────┐
│   Next.js (web)     │───▶ │ Postgres │
│ SSR + API + admin   │     └──────────┘
│         │           │
│   /uploads mount ───┼───▶ host volume
└──────────┬──────────┘
           │
           ▼
       Resend SMTP
```

### Stack

| Layer          | Choice                                                    |
| -------------- | --------------------------------------------------------- |
| Framework      | Next.js (App Router) + TypeScript                         |
| Styling        | Tailwind CSS                                              |
| Database       | PostgreSQL 16                                             |
| ORM            | Prisma                                                    |
| Auth           | Auth.js (NextAuth v5), Credentials provider, DB sessions  |
| i18n           | `next-intl`                                               |
| Image handling | `sharp` (resize + WebP + EXIF strip)                      |
| Email          | Resend via SMTP (provider-agnostic; 4 env vars)           |
| Testing        | Vitest (unit + integration via `testcontainers`), Playwright (one smoke test) |
| Hosting        | Self-hosted on user's VPS via `docker-compose`            |

### Deployment

A `docker-compose.yml` with three services:

- **web** — Next.js app, exposes port 3000.
- **db** — Postgres 16 with a named host volume `postgres-data`.
- **migrator** — one-shot container that runs `prisma migrate deploy` on startup and exits.

Host volumes:
- `postgres-data` for database.
- `uploads` mounted into the web container at `/app/storage/uploads`.

All config (SMTP creds, DB URL, `NEXTAUTH_SECRET`, app URL) via a `.env` file on the host. Nothing secret in the image.

## Data model

Single unified `listings` table for both products and services. Type-specific behavior is driven by a `kind` enum.

### Tables

```
User
  id                 uuid pk
  email              text unique
  password_hash      text
  name               text
  phone              text
  address            text nullable
  locale             text default 'es'
  is_admin           boolean default false
  status             enum { pending, approved, rejected, deleted }
  created_at         timestamptz
  approved_at        timestamptz nullable
  approved_by_id     uuid nullable fk -> User.id

Listing
  id                     uuid pk
  owner_id               uuid nullable fk -> User.id     -- null iff source='external'
  kind                   enum { product, service }
  source                 enum { member, external }
  title                  text
  description            text
  category               text                            -- stored as string key of an enum
  price_cents            integer nullable                -- products: nullable; services: always null
  is_free                boolean default false           -- products only; mutually exclusive with price_cents
  state                  enum { active, sold, hidden }   -- 'sold' valid only when kind='product'
  external_contact_json  jsonb nullable                  -- { name, phone, email, url } when source='external'
  created_at             timestamptz
  updated_at             timestamptz

ListingImage
  id          uuid pk
  listing_id  uuid fk -> Listing.id (on delete cascade)
  path        text
  sort_order  integer

ProviderSuggestion
  id                uuid pk
  suggested_by_id   uuid fk -> User.id
  name              text
  category          text
  contact           text
  notes             text
  status            enum { pending, accepted, rejected }
  created_at        timestamptz
  reviewed_at       timestamptz nullable
  reviewed_by_id    uuid nullable fk -> User.id

Report
  id            uuid pk
  listing_id    uuid fk -> Listing.id
  reporter_id   uuid nullable fk -> User.id
  reason        text
  notes         text nullable
  created_at    timestamptz
  resolved_at   timestamptz nullable
  resolved_by_id uuid nullable fk -> User.id

AdminAction
  id             uuid pk
  admin_id       uuid fk -> User.id
  action         text     -- see enum list below
  target_type    enum { user, listing, suggestion, report }
  target_id      uuid nullable             -- null if target was hard-deleted
  notes          text nullable
  snapshot_json  jsonb                     -- relevant fields at time of action
  created_at     timestamptz

-- Auth.js standard tables: Session, Account, VerificationToken
```

### Admin action enum

`approved_user`, `rejected_user`, `promoted_admin`, `demoted_admin`, `deleted_user`, `edited_listing`, `deleted_listing`, `created_external_service`, `accepted_suggestion`, `rejected_suggestion`, `hid_listing_via_report`, `banned_user`, `dismissed_report`.

Every admin-side mutation goes through `lib/audit.ts`, which wraps the mutation in a Prisma transaction and writes the audit row atomically. The admin features in `src/features/admin/` call only this helper — they never reach for `prisma` directly. A lint rule disallows direct Prisma usage inside `src/features/admin/` so the convention is enforced at review time rather than by runtime inspection.

### Category enum

Stored as string keys; Spanish display names live in the locale file.

- **Product:** `FURNITURE`, `APPLIANCES`, `CLOTHING`, `TOOLS`, `TOYS`, `BOOKS`, `OTHER`.
- **Service:** `GARDENING`, `ELECTRICAL_PLUMBING`, `CLEANING`, `REPAIRS`, `CARE`, `OTHER`.

### Invariants (app-layer validation)

- `source='external'` ⇒ `kind='service'` AND `owner_id=null` AND `external_contact_json` set.
- `source='member'` ⇒ `owner_id` not null AND `external_contact_json=null`.
- `state='sold'` ⇒ `kind='product'`.
- `is_free=true` ⇒ `price_cents=null`.
- `kind='service'` ⇒ `price_cents=null` AND `is_free=false`.
- `category` must belong to the set valid for the listing's `kind` (product categories vs service categories).

All enforced in Zod schemas on insert/update, plus a small number of DB-level check constraints for the ones that are cheap to express.

## Public marketplace (routes)

| Route                | Purpose                                                                                   |
| -------------------- | ----------------------------------------------------------------------------------------- |
| `/`                  | Home. Search bar, products/services toggle, category chips, listing grid (3 cols desktop / stacked horizontal cards mobile), sort + filter controls. |
| `/products`          | Same grid, pre-filtered to `kind=product`.                                                |
| `/services`          | Same grid, pre-filtered to `kind=service`.                                                |
| `/listing/[id]`      | Detail: photo carousel, title, price (or "Gratis"/"Consultar"), description, category, seller info (or external contact), "Reportar" link. |
| `/new-listing`       | Multi-step create form: title → photos → description → price → category → review. |
| `/account`           | Current user's listings (tabs for active/sold/hidden), edit profile, change password, delete account. |
| `/suggest-provider`  | Suggestion form for a third-party provider. Goes to admin queue.                          |
| `/login`             | Sign in.                                                                                  |
| `/signup`            | Sign up. Creates pending account.                                                         |
| `/forgot-password`   | Request a password reset email.                                                           |
| `/reset-password`    | Set a new password via email-supplied token.                                              |
| `/terms`             | Static Markdown, linked from footer and signup form.                                      |
| `/privacy`           | Static Markdown, same.                                                                    |

### List view controls

- **Sort:** newest (default), price ↑, price ↓.
- **Filters:** category, price range, "only free", kind toggle.
- **Search bar:** full-text across title + description, all kinds, case/accent insensitive.

### Listing detail UX notes

- **Contact info is visible only to logged-in, approved users.** Anonymous visitors see "Iniciá sesión para contactar al vendedor."
- A small note below the contact info: *"Contactá con el vendedor directamente por teléfono, WhatsApp o email."*
- For products: owner can mark sold, hide, edit, or delete from the detail page if it's theirs.
- For services (member): owner can hide, edit, or delete.
- For external services: only admins see edit/delete controls.

### Multi-step create form

One field (or small group of fields) per screen. Back/Next buttons, with progress indicator at top ("Paso 2 de 6"). Draft is kept in `localStorage` so a refresh doesn't lose work. Photos step supports multi-select from the phone gallery, shows thumbnails with a trash icon, drag-to-reorder on desktop and ↑/↓ buttons on mobile.

### Help hints

Every non-obvious field has a `(?)` icon that expands a one-sentence hint. First-time visitors to `/new-listing` see a banner at the top: *"Publicar un artículo es sencillo. Si te atascás, llamá o escribile al administrador."*

### Device target

Fully responsive. Mobile uses horizontal-card list view (wider photo, price visible without tap). Desktop uses a 3-column grid. Breakpoint at 768 px. Typography scales up slightly on desktop.

## Admin area

Shared layout with the public app. All `/admin/*` routes gated by middleware checking `session.user.isAdmin`. An "Administración" link renders in the main nav only for admins.

| Route                 | Purpose                                                                     |
| --------------------- | --------------------------------------------------------------------------- |
| `/admin`              | Dashboard with counts (total users, pending approvals, listings, suggestions, open reports) + a queue of items needing attention. |
| `/admin/users`        | All users. Filter by status. Actions: approve / reject (optional note) / promote to admin / demote / delete. |
| `/admin/listings`     | All listings. Search + filter by kind / state / source. Edit or delete any listing. Create new external service. |
| `/admin/suggestions`  | Third-party suggestion queue. Accept (opens external-service form pre-filled) / reject (optional note) / dismiss. |
| `/admin/reports`      | Reported listings queue. View / hide the listing / ignore / ban the owner. |
| `/admin/audit`        | Reverse-chronological audit log. Filter by admin, action, target type, date range. Read-only. |

### Admin-side emails

- **New signup** → all admins notified.
- **New suggestion** → all admins notified.
- **New report** → all admins notified.

Each email contains a magic token link that opens the relevant admin detail page. Clicking the link does not auto-approve — the admin still confirms the action on-page. Tokens are single-use and expire after 7 days.

### External service listing

Admins create external services through the same form regular users use for listings, with two differences: `source` is forced to `external`, `owner_id` is null, and the normal seller fields are replaced with `external_contact_json` (name, phone, email, URL).

## Auth & access

### Signup flow

1. User fills the signup form (name, email, phone, optional address, password, implicit `locale=es`). Password minimum 8 characters, no other rules. Forms include a "show password" toggle.
2. `User` row created with `status='pending'`. Password hashed with bcrypt cost 12. No email verification step — admin approval is the trust gate.
3. Emails fire: all admins get a "new signup" email; the user gets an acknowledgement email.
4. Login attempts by pending users return a Spanish message explaining the account is awaiting approval.
5. Admin approves → audit row written → user receives a "your account is active" email.

### Sessions

- Database-backed sessions (so admins can revoke).
- Rolling 30-day expiry, refreshed on activity.
- JWT mode off.

### Password reset

User enters email → email with a signed, single-use, 1-hour token → user sets a new password. If the email doesn't exist in the database, the request silently succeeds (no email enumeration).

### Rate limiting

In-memory per-IP counter (single-container deployment makes this fine). Library: a small hand-rolled wrapper or `@upstash/ratelimit` with a local memory adapter. Limits:

| Action                     | Limit                                      |
| -------------------------- | ------------------------------------------ |
| Signup                     | 3 per IP per hour                          |
| Login                      | 5 attempts per IP per 5 min → 15-min lock  |
| Password reset request     | 3 per email per hour                       |
| Suggestion form submission | 5 per IP per hour                          |
| Listing creation           | 20 per user per hour (anti-spam safety)    |

No CAPTCHA.

### Privacy & visibility

- Public (anonymous) visitors: can browse listings, open detail pages, and search. **Cannot** see seller contact info, cannot post, cannot report.
- Logged-in approved users: full access. Can see contacts, post, report, suggest providers.
- Logged-in pending users: blocked at login with a pending-approval message.

### Soft delete

Deleting a user (either user self-delete or admin delete) sets `status='deleted'`, rewrites `email` to `deleted-<uuid>@local` so the slot is reusable, moves all their listings to `state='hidden'`, and writes an audit row with a snapshot of the original values.

### Uploads

- MIME sniffed server-side.
- Allowed types: `image/jpeg`, `image/png`, `image/webp`, `image/heic` (HEIC converted to WebP on upload).
- Max upload 10 MB before processing.
- Auto-resized to max 1600 px on the long edge; re-encoded as WebP quality 80; EXIF stripped.
- Files renamed to random UUIDs under `/storage/uploads/<yyyy>/<mm>/<uuid>.webp`.
- Per listing: up to 5 images for products, 3 for services. First upload is the cover; owner can reorder.

## i18n & code conventions

- **URLs, database, code, filenames, comments: English.** Every one.
- **User-facing strings: Spanish**, all in `src/messages/es.json`.
- Locale routing initially off (no `/es/...` prefix) — URLs stay clean. Re-enabling it later is a `next-intl` middleware config change.
- Date/number formatting uses `Intl` with the user's `locale` from the DB.
- Category enum keys are English; display names are in the locale file (e.g., `categories.product.FURNITURE = "Muebles"`).

## Project structure

```
pizarrera-marketplace/
├─ src/
│  ├─ app/
│  │  ├─ (marketplace)/              # public-side routes
│  │  ├─ (auth)/                     # login, signup, forgot-password, reset-password
│  │  ├─ admin/                      # /admin/*, layout enforces is_admin
│  │  └─ api/                        # route handlers (uploads, auth callbacks, webhooks)
│  ├─ components/                    # shared UI primitives
│  ├─ features/                      # feature-scoped code
│  │  ├─ listings/                   # { actions, queries, schema, components }
│  │  ├─ users/
│  │  ├─ admin/
│  │  ├─ suggestions/
│  │  └─ reports/
│  ├─ lib/
│  │  ├─ auth.ts                     # Auth.js config
│  │  ├─ db.ts                       # Prisma client singleton
│  │  ├─ email.ts                    # Resend SMTP wrapper + templates
│  │  ├─ uploads.ts                  # sharp pipeline
│  │  ├─ rate-limit.ts
│  │  └─ audit.ts                    # admin action logger
│  ├─ messages/
│  │  └─ es.json
│  └─ middleware.ts                  # i18n + admin guard + rate limit
├─ prisma/
│  ├─ schema.prisma
│  └─ migrations/
├─ public/
├─ storage/                          # bind-mounted, not in image
├─ tests/
│  ├─ unit/
│  ├─ integration/
│  └─ e2e/
├─ docker-compose.yml
├─ Dockerfile
└─ .env.example
```

## Design system

### Palette A — "Oasis"

| Token         | Hex       | Usage                              |
| ------------- | --------- | ---------------------------------- |
| `primary`     | `#1e8a5e` | Buttons, links, prices             |
| `mint`        | `#7bdcb5` | Accents, gradient photo placeholders |
| `mint-soft`   | `#e6f7ef` | Tag backgrounds, subtle fills     |
| `bg`          | `#f6fbf8` | Page background                    |
| `surface`     | `#ffffff` | Cards, modals                      |
| `text`        | `#0f1f18` | Primary text                       |
| `text-muted`  | `#5a6b62` | Metadata, placeholders             |

### Typography

System font stack (`-apple-system, system-ui, ...`). Base 17 px, never below 14 px. Headings scale up on desktop.

### Tap targets

Minimum 44 × 44 px. No destructive action behind a tiny icon alone — always paired with a label.

### No modals for destructive actions

"Delete listing" navigates to a full-page confirmation screen ("¿Seguro que querés eliminar este artículo? Esta acción no se puede deshacer.") rather than a modal. Less confusing for seniors.

## Error handling

- **Server actions** return typed results: `{ ok: true, data } | { ok: false, error: 'CODE' }`. They never throw to the client.
- **Client components** map error codes to Spanish messages via the locale file.
- **Global error boundary** at the app root. Logs the error and shows a friendly page: *"Algo salió mal. Por favor intentá de nuevo o contactá al administrador."*
- **Server logs**: structured JSON to stdout, captured by Docker.

## Testing

Deliberately light and proportional to the scale.

- **Unit (Vitest):** Zod schemas, category enum mapping, image MIME sniffing, rate-limit wrapper, audit helper. Fast, per-commit.
- **Integration (Vitest + `testcontainers` Postgres):** signup → approval flow, listing CRUD with ownership rules, admin mutations writing audit rows, soft-delete flow, invariants (e.g., you cannot mark a service "sold"). Roughly 15–20 tests covering happy paths and enforced invariants.
- **E2E (Playwright):** one smoke test that logs in, creates a listing, verifies it appears in the list and on its detail page.
- **Not tested:** exact styling, animations, layout — manual check.

## Out of scope (for now)

- In-app messaging.
- In-app payments.
- Auto-expiration of stale listings.
- Multiple languages (but infrastructure is ready).
- Mobile native apps.
- Third-party analytics.
- CAPTCHAs.
- Public profile pages for users (only name is shown on listings; full contact gated behind login).

## Open questions

None blocking implementation. Category lists are finalizable at implementation time — add or remove entries in the enum + locale file.
