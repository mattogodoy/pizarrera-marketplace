# Foundation + Auth + Admin Approval — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stand up the Next.js monolith with Docker, Postgres, the full Prisma schema, i18n, design tokens, and end-to-end self-signup → admin-approval → login. After this plan, a neighbour can sign up, an admin can approve them (from `/admin/users`), and the neighbour can log in and see a placeholder home page.

**Architecture:** Monolithic Next.js (App Router, TypeScript) + Prisma/Postgres + Auth.js (Credentials + DB sessions) + next-intl (Spanish). Deployed via `docker-compose` (web, db, migrator). The full schema ships in the first migration — later plans wire up UIs against already-migrated tables. Every admin mutation flows through `lib/audit.ts` and writes an `AdminAction` row in the same transaction.

**Tech Stack:** Next.js 16, React 19, TypeScript, Tailwind CSS v4, Prisma 5, PostgreSQL 16, Auth.js v5 (NextAuth), next-intl, Zod, bcryptjs, nodemailer (SMTP), Vitest, `@testcontainers/postgresql`, Playwright, sharp, Docker.

*(The scaffold in Task 1 locked in Next 16 + Tailwind v4. Downstream tasks have been revised accordingly — in particular, Tailwind config is CSS-first via `@theme` blocks, not `tailwind.config.ts`.)*

**Spec reference:** `docs/superpowers/specs/2026-04-21-pizarrera-marketplace-design.md`

---

## File Structure (created by end of plan)

```
pizarrera-marketplace/
├─ Dockerfile
├─ docker-compose.yml
├─ .dockerignore
├─ .env.example
├─ package.json
├─ tsconfig.json
├─ next.config.ts
├─ tailwind.config.ts
├─ postcss.config.js
├─ vitest.config.ts
├─ playwright.config.ts
├─ README.md
├─ prisma/
│  ├─ schema.prisma
│  └─ seed.ts
├─ src/
│  ├─ middleware.ts                          # admin guard + i18n
│  ├─ messages/
│  │  └─ es.json                             # all Spanish strings
│  ├─ i18n.ts                                # next-intl request config
│  ├─ app/
│  │  ├─ layout.tsx                          # root layout, NextIntl provider, session provider
│  │  ├─ globals.css                         # Tailwind entrypoint, design tokens
│  │  ├─ page.tsx                            # placeholder home
│  │  ├─ not-found.tsx
│  │  ├─ error.tsx                           # global error boundary
│  │  ├─ (auth)/
│  │  │  ├─ login/page.tsx
│  │  │  └─ signup/page.tsx
│  │  ├─ admin/
│  │  │  ├─ layout.tsx                       # is_admin guard
│  │  │  ├─ page.tsx                         # dashboard
│  │  │  └─ users/
│  │  │     ├─ page.tsx                      # list
│  │  │     └─ [id]/page.tsx                 # detail + actions
│  │  └─ api/
│  │     └─ auth/[...nextauth]/route.ts
│  ├─ components/
│  │  ├─ layout/Header.tsx
│  │  ├─ layout/Footer.tsx
│  │  └─ ui/{Button.tsx,Field.tsx,Input.tsx,PasswordInput.tsx}
│  ├─ features/
│  │  ├─ auth/
│  │  │  ├─ schema.ts                        # Zod signup/login
│  │  │  ├─ service.ts                       # createUser, verifyCredentials
│  │  │  └─ actions.ts                       # signupAction
│  │  └─ admin/
│  │     ├─ users/
│  │     │  ├─ actions.ts                    # approve/reject/promote/demote/delete
│  │     │  ├─ service.ts                    # pure domain operations (uses audit.ts)
│  │     │  └─ queries.ts                    # listUsers, getUser
│  │     └─ index.ts                         # re-exports
│  └─ lib/
│     ├─ env.ts                              # zod-parsed env
│     ├─ db.ts                               # Prisma singleton
│     ├─ auth.ts                             # Auth.js config (NextAuth v5)
│     ├─ email.ts                            # SMTP transport + sendEmail()
│     ├─ email-templates.ts                  # string-based templates
│     ├─ rate-limit.ts                       # in-memory token bucket
│     └─ audit.ts                            # transactional audit helper
└─ tests/
   ├─ setup.ts                               # Vitest setup (testcontainers Postgres)
   ├─ unit/
   │  ├─ auth-schema.test.ts
   │  ├─ rate-limit.test.ts
   │  └─ audit.test.ts
   ├─ integration/
   │  └─ signup-approval-login.test.ts
   └─ e2e/
      └─ smoke.spec.ts
```

**File responsibilities at a glance:**
- `features/auth/service.ts` holds domain logic that can be tested in isolation; server actions in `actions.ts` just wire HTTP → service.
- `features/admin/users/service.ts` calls `lib/audit.ts` (never bare `prisma`). `queries.ts` is read-only (no audit needed).
- `lib/audit.ts` is the single chokepoint for admin mutations: it wraps a callback in a Prisma transaction, writes the `AdminAction` row, and returns the callback's result.
- `lib/auth.ts` is the Auth.js v5 config — the same object is imported by server actions, middleware, and the API route.

---

## Conventions used in this plan

- **TDD where meaningful** (services, schemas, helpers). Skipped for pure UI scaffolds — those have manual verification steps instead.
- **Every task ends with a commit.** Commit messages follow `feat:`/`chore:`/`test:` prefixes.
- **No Claude co-author** on commits (per project rule).
- Commands are shown with the expected outcome so you can compare.

---

## Task 1: Initialize Next.js project

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `.gitignore` (extend), `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/globals.css`

- [ ] **Step 1: Initialize Next.js app**

Run from the repo root (which is already a git repo with the spec committed):

```bash
npx create-next-app@latest . \
  --ts --tailwind --eslint --app --src-dir \
  --import-alias "@/*" --no-turbopack --use-npm --yes
```

Expected: Next.js app scaffolded in the current directory. It may prompt to proceed with files present — accept.

- [ ] **Step 2: Verify the dev server boots**

```bash
npm run dev
```

Expected: `▲ Next.js 15.x` starts on `http://localhost:3000`, default welcome page renders. Stop with Ctrl-C.

- [ ] **Step 3: Extend `.gitignore`**

Append to `.gitignore`:

```
# env
.env
.env.local

# storage (bind-mounted in docker)
storage/

# testcontainers leftovers
.testcontainers/
```

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "chore: scaffold Next.js app with TS and Tailwind"
```

---

## Task 2: Install project dependencies

**Files:**
- Modify: `package.json`

- [ ] **Step 1: Install runtime deps**

```bash
npm install \
  @auth/prisma-adapter@^2 next-auth@beta \
  @prisma/client@^5 bcryptjs \
  next-intl@^4 \
  nodemailer \
  sharp \
  zod
```

*(Note: bumped from `^3` to `^4` because `next-intl@^3` peer-deps cap at Next 15. `^4` supports Next 16. API used in this plan is compatible.)*

- [ ] **Step 2: Install dev deps**

```bash
npm install -D \
  prisma@^5 \
  @types/bcryptjs @types/nodemailer \
  vitest @vitest/coverage-v8 \
  @testcontainers/postgresql testcontainers \
  @playwright/test \
  eslint-plugin-boundaries
```

- [ ] **Step 3: Add scripts to `package.json`**

Edit the `"scripts"` block so it reads:

```json
{
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start",
    "lint": "next lint",
    "test": "vitest run",
    "test:watch": "vitest",
    "test:e2e": "playwright test",
    "prisma:generate": "prisma generate",
    "prisma:migrate": "prisma migrate dev",
    "prisma:migrate:deploy": "prisma migrate deploy",
    "prisma:seed": "tsx prisma/seed.ts"
  }
}
```

Install `tsx` for the seed script:

```bash
npm install -D tsx
```

- [ ] **Step 4: Commit**

```bash
git add package.json package-lock.json
git commit -m "chore: install auth, prisma, i18n, test deps"
```

---

## Task 3: Env config helper

**Files:**
- Create: `src/lib/env.ts`, `.env.example`
- Test: `tests/unit/env.test.ts`

- [ ] **Step 1: Write the failing test**

Create `tests/unit/env.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { loadEnv } from '@/lib/env';

describe('loadEnv', () => {
  it('parses valid env', () => {
    const env = loadEnv({
      DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
      NEXTAUTH_SECRET: 'a'.repeat(32),
      NEXTAUTH_URL: 'http://localhost:3000',
      SMTP_HOST: 'smtp.example.com',
      SMTP_PORT: '587',
      SMTP_USER: 'user',
      SMTP_PASS: 'pass',
      SMTP_FROM: 'noreply@lapizarrera.com',
      APP_URL: 'http://localhost:3000',
    });
    expect(env.SMTP_PORT).toBe(587);
  });

  it('rejects a missing secret', () => {
    expect(() => loadEnv({ DATABASE_URL: 'x' } as unknown as NodeJS.ProcessEnv)).toThrow();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
npm test -- tests/unit/env.test.ts
```

Expected: FAIL — `@/lib/env` not found.

- [ ] **Step 3: Write `src/lib/env.ts`**

```ts
import { z } from 'zod';

const Schema = z.object({
  DATABASE_URL: z.string().url(),
  NEXTAUTH_SECRET: z.string().min(32),
  NEXTAUTH_URL: z.string().url(),
  APP_URL: z.string().url(),
  SMTP_HOST: z.string().min(1),
  SMTP_PORT: z.coerce.number().int().positive(),
  SMTP_USER: z.string().min(1),
  SMTP_PASS: z.string().min(1),
  SMTP_FROM: z.string().email(),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
});

export type Env = z.infer<typeof Schema>;

export function loadEnv(src: NodeJS.ProcessEnv = process.env): Env {
  return Schema.parse(src);
}

export const env: Env = loadEnv();
```

- [ ] **Step 4: Set up Vitest**

Create `vitest.config.ts`:

```ts
import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  test: {
    environment: 'node',
    setupFiles: ['tests/setup.ts'],
  },
  resolve: {
    alias: { '@': path.resolve(__dirname, 'src') },
  },
});
```

Create `tests/setup.ts` (empty for now — will be extended later):

```ts
// placeholder; integration tests extend this
export {};
```

- [ ] **Step 5: Write `.env.example`**

```
DATABASE_URL=postgresql://pizarrera:pizarrera@db:5432/pizarrera
NEXTAUTH_SECRET=replace-with-a-32-char-random-string-xxxxxxx
NEXTAUTH_URL=http://localhost:3000
APP_URL=http://localhost:3000
SMTP_HOST=smtp.resend.com
SMTP_PORT=587
SMTP_USER=resend
SMTP_PASS=your-resend-api-key
SMTP_FROM=noreply@lapizarrera.com
NODE_ENV=development
```

- [ ] **Step 6: Run test to verify it passes**

```bash
npm test -- tests/unit/env.test.ts
```

Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add src/lib/env.ts tests/unit/env.test.ts tests/setup.ts vitest.config.ts .env.example
git commit -m "feat: zod-parsed env config"
```

---

## Task 4: Docker setup

**Files:**
- Create: `Dockerfile`, `.dockerignore`, `docker-compose.yml`

- [ ] **Step 1: Write `Dockerfile`**

```dockerfile
# syntax=docker/dockerfile:1.6
FROM node:20-bookworm-slim AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS deps
COPY package*.json ./
RUN npm ci

FROM deps AS build
COPY . .
RUN npx prisma generate
RUN npm run build

FROM base AS runtime
ENV NODE_ENV=production
COPY --from=deps /app/node_modules ./node_modules
COPY --from=build /app/.next ./.next
COPY --from=build /app/public ./public
COPY --from=build /app/prisma ./prisma
COPY package*.json next.config.ts ./
RUN mkdir -p /app/storage/uploads
EXPOSE 3000
CMD ["npm", "start"]
```

- [ ] **Step 2: Write `.dockerignore`**

```
node_modules
.next
.git
.env
.env.local
storage
tests
docs
.superpowers
```

- [ ] **Step 3: Write `docker-compose.yml`**

```yaml
services:
  db:
    image: postgres:16-alpine
    restart: unless-stopped
    environment:
      POSTGRES_USER: pizarrera
      POSTGRES_PASSWORD: pizarrera
      POSTGRES_DB: pizarrera
    volumes:
      - postgres-data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U pizarrera"]
      interval: 5s
      timeout: 5s
      retries: 10

  migrator:
    build: .
    command: ["npx", "prisma", "migrate", "deploy"]
    env_file: .env
    depends_on:
      db:
        condition: service_healthy

  web:
    build: .
    restart: unless-stopped
    env_file: .env
    ports:
      - "3000:3000"
    volumes:
      - uploads:/app/storage/uploads
    depends_on:
      migrator:
        condition: service_completed_successfully

volumes:
  postgres-data:
  uploads:
```

- [ ] **Step 4: Smoke test locally (without building yet)**

Start Postgres only:

```bash
docker compose up -d db
docker compose ps
```

Expected: `db` is `healthy` within ~10s. Stop with `docker compose down`.

- [ ] **Step 5: Commit**

```bash
git add Dockerfile .dockerignore docker-compose.yml
git commit -m "chore: docker compose (db, migrator, web)"
```

---

## Task 5: Prisma schema and initial migration

**Files:**
- Create: `prisma/schema.prisma`

- [ ] **Step 1: Initialize Prisma**

```bash
npx prisma init --datasource-provider postgresql
```

This creates `prisma/schema.prisma` and adds `DATABASE_URL` to a new `.env`. Overwrite `.env` with a local-dev value:

```
DATABASE_URL=postgresql://pizarrera:pizarrera@localhost:5432/pizarrera
NEXTAUTH_SECRET=dev-secret-replace-me-with-32-chars-of-junk
NEXTAUTH_URL=http://localhost:3000
APP_URL=http://localhost:3000
SMTP_HOST=localhost
SMTP_PORT=1025
SMTP_USER=test
SMTP_PASS=test
SMTP_FROM=dev@localhost
NODE_ENV=development
```

- [ ] **Step 2: Write the full schema**

Replace `prisma/schema.prisma` with:

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

enum UserStatus {
  pending
  approved
  rejected
  deleted
}

enum ListingKind {
  product
  service
}

enum ListingSource {
  member
  external
}

enum ListingState {
  active
  sold
  hidden
}

enum SuggestionStatus {
  pending
  accepted
  rejected
}

enum AdminActionType {
  approved_user
  rejected_user
  promoted_admin
  demoted_admin
  deleted_user
  edited_listing
  deleted_listing
  created_external_service
  accepted_suggestion
  rejected_suggestion
  hid_listing_via_report
  banned_user
  dismissed_report
}

enum AdminActionTarget {
  user
  listing
  suggestion
  report
}

model User {
  id              String     @id @default(uuid())
  email           String     @unique
  passwordHash    String     @map("password_hash")
  name            String
  phone           String
  address         String?
  locale          String     @default("es")
  isAdmin         Boolean    @default(false) @map("is_admin")
  status          UserStatus @default(pending)
  createdAt       DateTime   @default(now()) @map("created_at")
  approvedAt      DateTime?  @map("approved_at")
  approvedById    String?    @map("approved_by_id")
  approvedBy      User?      @relation("UserApprovedBy", fields: [approvedById], references: [id])
  approvedUsers   User[]     @relation("UserApprovedBy")

  listings        Listing[]
  reports         Report[]           @relation("ReportReporter")
  resolvedReports Report[]           @relation("ReportResolvedBy")
  suggestions     ProviderSuggestion[] @relation("SuggestionSuggestedBy")
  reviewedSuggestions ProviderSuggestion[] @relation("SuggestionReviewedBy")
  adminActions    AdminAction[]

  sessions        Session[]
  accounts        Account[]

  @@map("users")
}

model Listing {
  id                   String        @id @default(uuid())
  ownerId              String?       @map("owner_id")
  owner                User?         @relation(fields: [ownerId], references: [id])
  kind                 ListingKind
  source               ListingSource
  title                String
  description          String
  category             String
  priceCents           Int?          @map("price_cents")
  isFree               Boolean       @default(false) @map("is_free")
  state                ListingState  @default(active)
  externalContactJson  Json?         @map("external_contact_json")
  createdAt            DateTime      @default(now()) @map("created_at")
  updatedAt            DateTime      @updatedAt @map("updated_at")

  images  ListingImage[]
  reports Report[]

  @@index([kind, state])
  @@index([ownerId])
  @@map("listings")
}

model ListingImage {
  id         String  @id @default(uuid())
  listingId  String  @map("listing_id")
  listing    Listing @relation(fields: [listingId], references: [id], onDelete: Cascade)
  path       String
  sortOrder  Int     @map("sort_order")

  @@index([listingId])
  @@map("listing_images")
}

model ProviderSuggestion {
  id             String           @id @default(uuid())
  suggestedById  String           @map("suggested_by_id")
  suggestedBy    User             @relation("SuggestionSuggestedBy", fields: [suggestedById], references: [id])
  name           String
  category       String
  contact        String
  notes          String
  status         SuggestionStatus @default(pending)
  createdAt      DateTime         @default(now()) @map("created_at")
  reviewedAt     DateTime?        @map("reviewed_at")
  reviewedById   String?          @map("reviewed_by_id")
  reviewedBy     User?            @relation("SuggestionReviewedBy", fields: [reviewedById], references: [id])

  @@map("provider_suggestions")
}

model Report {
  id            String    @id @default(uuid())
  listingId     String    @map("listing_id")
  listing       Listing   @relation(fields: [listingId], references: [id], onDelete: Cascade)
  reporterId    String?   @map("reporter_id")
  reporter      User?     @relation("ReportReporter", fields: [reporterId], references: [id])
  reason        String
  notes         String?
  createdAt     DateTime  @default(now()) @map("created_at")
  resolvedAt    DateTime? @map("resolved_at")
  resolvedById  String?   @map("resolved_by_id")
  resolvedBy    User?     @relation("ReportResolvedBy", fields: [resolvedById], references: [id])

  @@map("reports")
}

model AdminAction {
  id           String             @id @default(uuid())
  adminId      String             @map("admin_id")
  admin        User               @relation(fields: [adminId], references: [id])
  action       AdminActionType
  targetType   AdminActionTarget  @map("target_type")
  targetId     String?            @map("target_id")
  notes        String?
  snapshotJson Json               @map("snapshot_json")
  createdAt    DateTime           @default(now()) @map("created_at")

  @@index([adminId, createdAt])
  @@index([targetType, targetId])
  @@map("admin_actions")
}

// Auth.js tables
model Account {
  id                String   @id @default(uuid())
  userId            String   @map("user_id")
  type              String
  provider          String
  providerAccountId String   @map("provider_account_id")
  refresh_token     String?  @db.Text
  access_token      String?  @db.Text
  expires_at        Int?
  token_type        String?
  scope             String?
  id_token          String?  @db.Text
  session_state     String?
  user              User     @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([provider, providerAccountId])
  @@map("auth_accounts")
}

model Session {
  id           String   @id @default(uuid())
  sessionToken String   @unique @map("session_token")
  userId       String   @map("user_id")
  expires      DateTime
  user         User     @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@map("auth_sessions")
}

model VerificationToken {
  identifier String
  token      String   @unique
  expires    DateTime

  @@unique([identifier, token])
  @@map("auth_verification_tokens")
}
```

- [ ] **Step 3: Run Postgres and create the first migration**

```bash
docker compose up -d db
npx prisma migrate dev --name init
```

Expected: Migration `init` created under `prisma/migrations/`. Prisma client generated.

- [ ] **Step 4: Verify with Prisma Studio**

```bash
npx prisma studio &
```

Open http://localhost:5555 in a browser: tables `users`, `listings`, `listing_images`, `provider_suggestions`, `reports`, `admin_actions`, `auth_accounts`, `auth_sessions`, `auth_verification_tokens` all exist.

Kill the Studio process when done.

- [ ] **Step 5: Commit**

```bash
git add prisma/schema.prisma prisma/migrations .env.example
git commit -m "feat: initial prisma schema and migration"
```

---

## Task 6: Prisma client singleton (`lib/db.ts`)

**Files:**
- Create: `src/lib/db.ts`

- [ ] **Step 1: Write the singleton**

```ts
import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}
```

- [ ] **Step 2: Commit**

```bash
git add src/lib/db.ts
git commit -m "feat: prisma client singleton"
```

---

## Task 7: Design tokens (Tailwind v4, CSS-first)

Tailwind v4 uses CSS-first configuration via `@theme` blocks, not `tailwind.config.ts`. Class names (`bg-primary`, `text-text-muted`, etc.) are derived directly from `--color-*` custom properties. The scaffold from Task 1 put a default `@theme inline` block in `globals.css`; we overwrite it with our Oasis palette.

**Files:**
- Overwrite: `src/app/globals.css`

- [ ] **Step 1: Overwrite `src/app/globals.css`**

```css
@import "tailwindcss";

@theme {
  --color-bg: #f6fbf8;
  --color-surface: #ffffff;
  --color-primary: #1e8a5e;
  --color-primary-fg: #ffffff;
  --color-mint: #7bdcb5;
  --color-mint-soft: #e6f7ef;
  --color-text: #0f1f18;
  --color-text-muted: #5a6b62;

  --font-sans: -apple-system, system-ui, "Segoe UI", Roboto, sans-serif;
}

html, body {
  background-color: var(--color-bg);
  color: var(--color-text);
  font-family: var(--font-sans);
  font-size: 17px;
}

@media (min-width: 768px) {
  html, body { font-size: 18px; }
}

:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}
```

**Class-name notes (important for every downstream task that uses Tailwind):**
- `bg-primary`, `text-primary`, `border-primary` → `--color-primary`.
- `bg-primary-fg`, `text-primary-fg` → `--color-primary-fg`.
- `bg-mint`, `bg-mint-soft` → `--color-mint`, `--color-mint-soft`.
- `bg-surface`, `bg-bg` → `--color-surface`, `--color-bg`.
- `text-text`, `text-text-muted` → `--color-text`, `--color-text-muted`.
- Opacity modifiers (e.g., `bg-primary/90`, `border-text-muted/10`) and focus/hover variants work exactly like v3.

- [ ] **Step 2: Verify the build still works**

```bash
npm run build
```

Expected: the build completes without errors. (The scaffold page that renders from `page.tsx` will still use its default colors until Task 8 rewrites it — no visible change yet, this task is only about tokens being registered.)

- [ ] **Step 3: Commit**

```bash
git add src/app/globals.css
git commit -m "feat: design tokens (palette A – Oasis)"
```

---

## Task 8: i18n setup (next-intl, Spanish only)

**Files:**
- Create: `src/messages/es.json`, `src/i18n.ts`, `src/middleware.ts`
- Modify: `next.config.ts`, `src/app/layout.tsx`

- [ ] **Step 1: Write `src/messages/es.json` (starter set)**

```json
{
  "app": {
    "name": "La Pizarrera",
    "tagline": "El mercadillo del barrio"
  },
  "nav": {
    "home": "Inicio",
    "login": "Iniciar sesión",
    "signup": "Crear cuenta",
    "logout": "Cerrar sesión",
    "admin": "Administración",
    "account": "Mi cuenta"
  },
  "auth": {
    "signup": {
      "title": "Crear cuenta",
      "name": "Nombre completo",
      "email": "Correo electrónico",
      "phone": "Teléfono",
      "address": "Dirección (opcional)",
      "addressHint": "Si la completás, se mostrará en tus publicaciones.",
      "password": "Contraseña",
      "passwordHint": "Mínimo 8 caracteres.",
      "submit": "Crear cuenta",
      "success": "¡Listo! Recibirás un correo cuando un administrador apruebe tu cuenta."
    },
    "login": {
      "title": "Iniciar sesión",
      "email": "Correo electrónico",
      "password": "Contraseña",
      "submit": "Entrar",
      "forgot": "Olvidé mi contraseña",
      "errors": {
        "invalid": "Correo o contraseña incorrectos.",
        "pending": "Tu cuenta está pendiente de aprobación.",
        "rejected": "Tu cuenta fue rechazada. Contactá al administrador.",
        "deleted": "Esta cuenta fue eliminada."
      }
    }
  },
  "admin": {
    "dashboard": {
      "title": "Panel de administración",
      "users": "Usuarios",
      "pending": "Pendientes de aprobación"
    },
    "users": {
      "title": "Usuarios",
      "status": { "pending": "Pendiente", "approved": "Aprobado", "rejected": "Rechazado", "deleted": "Eliminado" },
      "actions": {
        "approve": "Aprobar",
        "reject": "Rechazar",
        "promote": "Hacer administrador",
        "demote": "Quitar administrador",
        "delete": "Eliminar"
      }
    }
  },
  "errors": {
    "generic": "Algo salió mal. Por favor intentá de nuevo o contactá al administrador.",
    "notFound": "No encontramos esta página."
  }
}
```

- [ ] **Step 2: Write `src/i18n.ts`**

```ts
import { getRequestConfig } from 'next-intl/server';

export default getRequestConfig(async () => {
  const locale = 'es';
  return {
    locale,
    messages: (await import(`./messages/${locale}.json`)).default,
  };
});
```

- [ ] **Step 3: Edit `next.config.ts`**

Replace with:

```ts
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./src/i18n.ts');

export default withNextIntl({});
```

- [ ] **Step 4: Write `src/middleware.ts` (i18n stub, admin guard added later)**

```ts
import { NextResponse, type NextRequest } from 'next/server';

export function middleware(_req: NextRequest) {
  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico).*)'],
};
```

- [ ] **Step 5: Update `src/app/layout.tsx`**

Replace with:

```tsx
import type { Metadata } from 'next';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale, getMessages } from 'next-intl/server';
import './globals.css';

export const metadata: Metadata = {
  title: 'La Pizarrera',
  description: 'El mercadillo del barrio',
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const locale = await getLocale();
  const messages = await getMessages();
  return (
    <html lang={locale}>
      <body>
        <NextIntlClientProvider locale={locale} messages={messages}>
          {children}
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
```

- [ ] **Step 6: Update `src/app/page.tsx`**

Replace with:

```tsx
import { useTranslations } from 'next-intl';

export default function HomePage() {
  const t = useTranslations('app');
  return (
    <main className="mx-auto max-w-4xl p-6">
      <h1 className="text-3xl font-bold text-primary">{t('name')}</h1>
      <p className="text-text-muted mt-2">{t('tagline')}</p>
    </main>
  );
}
```

- [ ] **Step 7: Verify in dev server**

```bash
npm run dev
```

Open http://localhost:3000 — you should see "La Pizarrera" in green over the pale-green background.

- [ ] **Step 8: Commit**

```bash
git add next.config.ts src/i18n.ts src/middleware.ts src/messages src/app/layout.tsx src/app/page.tsx
git commit -m "feat: next-intl with Spanish locale"
```

---

## Task 9: UI primitives

**Files:**
- Create: `src/components/ui/Button.tsx`, `src/components/ui/Input.tsx`, `src/components/ui/Field.tsx`, `src/components/ui/PasswordInput.tsx`

- [ ] **Step 1: `Button.tsx`**

```tsx
import { cn } from '@/lib/cn';
import { forwardRef, type ButtonHTMLAttributes } from 'react';

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost';

const styles: Record<Variant, string> = {
  primary: 'bg-primary text-primary-fg hover:bg-primary/90 disabled:opacity-50',
  secondary: 'bg-mint-soft text-primary hover:bg-mint-soft/70 disabled:opacity-50',
  danger: 'bg-red-600 text-white hover:bg-red-700 disabled:opacity-50',
  ghost: 'bg-transparent text-text hover:bg-mint-soft',
};

export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }>(
  ({ className, variant = 'primary', ...rest }, ref) => (
    <button
      ref={ref}
      className={cn(
        'inline-flex items-center justify-center rounded-lg px-4 py-3 text-base font-semibold min-h-[44px] focus-visible:outline-primary',
        styles[variant],
        className,
      )}
      {...rest}
    />
  ),
);
Button.displayName = 'Button';
```

- [ ] **Step 2: `Input.tsx`**

```tsx
import { cn } from '@/lib/cn';
import { forwardRef, type InputHTMLAttributes } from 'react';

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...rest }, ref) => (
    <input
      ref={ref}
      className={cn(
        'w-full rounded-lg border border-text-muted/30 bg-surface px-4 py-3 text-base placeholder:text-text-muted/70 focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none',
        className,
      )}
      {...rest}
    />
  ),
);
Input.displayName = 'Input';
```

- [ ] **Step 3: `Field.tsx`**

```tsx
import { cn } from '@/lib/cn';
import type { ReactNode } from 'react';

type Props = {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
  className?: string;
};

export function Field({ id, label, hint, error, children, className }: Props) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-sm font-medium text-text">
        {label}
      </label>
      {children}
      {hint && !error && <p className="text-xs text-text-muted">{hint}</p>}
      {error && <p className="text-xs text-red-700">{error}</p>}
    </div>
  );
}
```

- [ ] **Step 4: `PasswordInput.tsx`**

```tsx
'use client';

import { useState } from 'react';
import { Input } from './Input';

export function PasswordInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Input {...props} type={visible ? 'text' : 'password'} className="pr-24" />
      <button
        type="button"
        className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md px-2 py-1 text-xs font-medium text-primary hover:bg-mint-soft"
        onClick={() => setVisible((v) => !v)}
        aria-pressed={visible}
      >
        {visible ? 'Ocultar' : 'Mostrar'}
      </button>
    </div>
  );
}
```

- [ ] **Step 5: `src/lib/cn.ts`**

```ts
export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}
```

- [ ] **Step 6: Commit**

```bash
git add src/components/ui src/lib/cn.ts
git commit -m "feat: UI primitives (Button, Input, Field, PasswordInput)"
```

---

## Task 10: Header + Footer + root layout wiring

**Files:**
- Create: `src/components/layout/Header.tsx`, `src/components/layout/Footer.tsx`
- Modify: `src/app/layout.tsx`

- [ ] **Step 1: `Header.tsx`**

```tsx
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { auth } from '@/lib/auth';

export async function Header() {
  const t = await getTranslations('nav');
  const session = await auth().catch(() => null);
  const user = session?.user;

  return (
    <header className="border-b border-text-muted/10 bg-surface">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
        <Link href="/" className="text-lg font-bold text-primary">
          La Pizarrera
        </Link>
        <nav className="flex items-center gap-4 text-sm">
          {user ? (
            <>
              <Link href="/account">{t('account')}</Link>
              {user.isAdmin && <Link href="/admin">{t('admin')}</Link>}
              <form action="/api/auth/signout" method="POST">
                <button type="submit" className="text-text-muted hover:text-primary">
                  {t('logout')}
                </button>
              </form>
            </>
          ) : (
            <>
              <Link href="/login">{t('login')}</Link>
              <Link
                href="/signup"
                className="rounded-lg bg-primary px-3 py-1.5 text-primary-fg font-semibold"
              >
                {t('signup')}
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
```

(Note: `@/lib/auth` is written in Task 12; this file will fail to type-check until then. That's OK — we commit in a working state *after* Task 12.)

- [ ] **Step 2: `Footer.tsx`**

```tsx
import Link from 'next/link';

export function Footer() {
  return (
    <footer className="mt-auto border-t border-text-muted/10 py-6 text-center text-xs text-text-muted">
      <div className="mx-auto max-w-5xl px-4">
        <Link href="/terms" className="mx-2 hover:text-primary">
          Términos
        </Link>
        ·
        <Link href="/privacy" className="mx-2 hover:text-primary">
          Privacidad
        </Link>
      </div>
    </footer>
  );
}
```

- [ ] **Step 3: Update `src/app/layout.tsx`**

Add the header/footer to the body:

```tsx
import type { Metadata } from 'next';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale, getMessages } from 'next-intl/server';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import './globals.css';

export const metadata: Metadata = { title: 'La Pizarrera', description: 'El mercadillo del barrio' };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  const messages = await getMessages();
  return (
    <html lang={locale}>
      <body className="min-h-screen flex flex-col">
        <NextIntlClientProvider locale={locale} messages={messages}>
          <Header />
          <div className="flex-1">{children}</div>
          <Footer />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
```

- [ ] **Step 4: Commit (defer this commit to after Task 12 so `Header` type-checks — but stage the files now)**

```bash
git add src/components/layout src/app/layout.tsx
# Do NOT commit yet; we'll commit in Task 12 when auth.ts exists.
```

---

## Task 11: Email scaffolding

**Files:**
- Create: `src/lib/email.ts`, `src/lib/email-templates.ts`
- Test: `tests/unit/email-templates.test.ts`

- [ ] **Step 1: Failing test**

```ts
import { describe, it, expect } from 'vitest';
import { signupAcknowledgementEmail, newSignupAdminEmail } from '@/lib/email-templates';

describe('email templates', () => {
  it('includes user name in acknowledgement', () => {
    const { subject, html } = signupAcknowledgementEmail({ name: 'María' });
    expect(subject).toMatch(/cuenta/i);
    expect(html).toContain('María');
  });

  it('includes approval link in admin notification', () => {
    const { html } = newSignupAdminEmail({
      userName: 'María',
      userEmail: 'maria@example.com',
      approvalUrl: 'https://app.local/admin/users/abc',
    });
    expect(html).toContain('https://app.local/admin/users/abc');
    expect(html).toContain('maria@example.com');
  });
});
```

Run: `npm test -- tests/unit/email-templates.test.ts` — FAIL.

- [ ] **Step 2: `src/lib/email-templates.ts`**

```ts
type Tpl = { subject: string; html: string; text: string };

export function signupAcknowledgementEmail(args: { name: string }): Tpl {
  const subject = '¡Bienvenido/a a La Pizarrera!';
  const body = `Hola ${args.name},\n\nRecibimos tu solicitud. Te avisaremos por correo cuando un administrador apruebe tu cuenta.\n\n— La Pizarrera`;
  return {
    subject,
    text: body,
    html: `<p>Hola <strong>${escapeHtml(args.name)}</strong>,</p><p>Recibimos tu solicitud. Te avisaremos por correo cuando un administrador apruebe tu cuenta.</p><p>— La Pizarrera</p>`,
  };
}

export function newSignupAdminEmail(args: {
  userName: string;
  userEmail: string;
  approvalUrl: string;
}): Tpl {
  const subject = `Nueva solicitud: ${args.userName}`;
  const text = `Un nuevo usuario quiere unirse a La Pizarrera.\nNombre: ${args.userName}\nEmail: ${args.userEmail}\nRevisá la solicitud: ${args.approvalUrl}`;
  const html = `<p>Un nuevo usuario quiere unirse a La Pizarrera.</p><p><strong>Nombre:</strong> ${escapeHtml(args.userName)}<br><strong>Email:</strong> ${escapeHtml(args.userEmail)}</p><p><a href="${args.approvalUrl}">Revisar la solicitud</a></p>`;
  return { subject, text, html };
}

export function accountApprovedEmail(args: { name: string; loginUrl: string }): Tpl {
  const subject = 'Tu cuenta fue aprobada';
  const text = `Hola ${args.name},\n\nTu cuenta en La Pizarrera fue aprobada. Ya podés iniciar sesión: ${args.loginUrl}`;
  const html = `<p>Hola <strong>${escapeHtml(args.name)}</strong>,</p><p>Tu cuenta fue aprobada. Ya podés iniciar sesión.</p><p><a href="${args.loginUrl}">Entrar</a></p>`;
  return { subject, text, html };
}

export function accountRejectedEmail(args: { name: string; note?: string }): Tpl {
  const subject = 'Sobre tu solicitud en La Pizarrera';
  const extra = args.note ? `\n\nNota del administrador: ${args.note}` : '';
  const text = `Hola ${args.name},\n\nLamentamos avisarte que tu solicitud no fue aprobada.${extra}`;
  const html = `<p>Hola <strong>${escapeHtml(args.name)}</strong>,</p><p>Lamentamos avisarte que tu solicitud no fue aprobada.</p>${args.note ? `<p><em>${escapeHtml(args.note)}</em></p>` : ''}`;
  return { subject, text, html };
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}
```

- [ ] **Step 3: Run tests**

`npm test -- tests/unit/email-templates.test.ts` — PASS.

- [ ] **Step 4: `src/lib/email.ts`**

```ts
import nodemailer from 'nodemailer';
import { env } from './env';

const transport = nodemailer.createTransport({
  host: env.SMTP_HOST,
  port: env.SMTP_PORT,
  secure: env.SMTP_PORT === 465,
  auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
});

export async function sendEmail(args: {
  to: string | string[];
  subject: string;
  html: string;
  text: string;
}) {
  await transport.sendMail({
    from: env.SMTP_FROM,
    to: Array.isArray(args.to) ? args.to.join(',') : args.to,
    subject: args.subject,
    html: args.html,
    text: args.text,
  });
}
```

- [ ] **Step 5: Commit**

```bash
git add src/lib/email.ts src/lib/email-templates.ts tests/unit/email-templates.test.ts
git commit -m "feat: email templates and SMTP transport"
```

---

## Task 12: Auth service + Auth.js config

**Files:**
- Create: `src/features/auth/schema.ts`, `src/features/auth/service.ts`, `src/lib/auth.ts`, `src/app/api/auth/[...nextauth]/route.ts`
- Test: `tests/unit/auth-schema.test.ts`

- [ ] **Step 1: Failing test for schemas**

```ts
import { describe, it, expect } from 'vitest';
import { signupSchema, loginSchema } from '@/features/auth/schema';

describe('signupSchema', () => {
  it('accepts a valid payload', () => {
    const r = signupSchema.safeParse({
      name: 'María López',
      email: 'maria@example.com',
      phone: '600111222',
      address: '',
      password: 'correcthorse',
    });
    expect(r.success).toBe(true);
  });

  it('rejects short passwords', () => {
    const r = signupSchema.safeParse({ name: 'x', email: 'a@b.c', phone: '1', address: '', password: 'short' });
    expect(r.success).toBe(false);
  });
});

describe('loginSchema', () => {
  it('requires email and password', () => {
    expect(loginSchema.safeParse({ email: 'a@b.c', password: 'whatever' }).success).toBe(true);
    expect(loginSchema.safeParse({ email: 'nope', password: '' }).success).toBe(false);
  });
});
```

Run: `npm test -- tests/unit/auth-schema.test.ts` — FAIL.

- [ ] **Step 2: `src/features/auth/schema.ts`**

```ts
import { z } from 'zod';

export const signupSchema = z.object({
  name: z.string().trim().min(1, 'Requerido').max(120),
  email: z.string().trim().email('Correo inválido').toLowerCase(),
  phone: z.string().trim().min(1, 'Requerido').max(40),
  address: z.string().trim().max(200).optional().default(''),
  password: z.string().min(8, 'Mínimo 8 caracteres').max(200),
});

export type SignupInput = z.infer<typeof signupSchema>;

export const loginSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(1),
});
```

Run tests — PASS.

- [ ] **Step 3: `src/features/auth/service.ts`**

```ts
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/db';
import { type SignupInput } from './schema';
import type { User, UserStatus } from '@prisma/client';

export async function createPendingUser(input: SignupInput): Promise<User> {
  const passwordHash = await bcrypt.hash(input.password, 12);
  return prisma.user.create({
    data: {
      email: input.email,
      passwordHash,
      name: input.name,
      phone: input.phone,
      address: input.address?.trim() || null,
      status: 'pending',
    },
  });
}

export type VerifyResult =
  | { kind: 'ok'; user: User }
  | { kind: 'invalid' }
  | { kind: 'status'; status: UserStatus };

export async function verifyCredentials(email: string, password: string): Promise<VerifyResult> {
  const user = await prisma.user.findUnique({ where: { email: email.toLowerCase().trim() } });
  if (!user) return { kind: 'invalid' };
  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) return { kind: 'invalid' };
  if (user.status !== 'approved') return { kind: 'status', status: user.status };
  return { kind: 'ok', user };
}
```

- [ ] **Step 4: `src/lib/auth.ts` (Auth.js v5 config)**

```ts
import NextAuth, { type DefaultSession } from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import { PrismaAdapter } from '@auth/prisma-adapter';
import { prisma } from './db';
import { env } from './env';
import { verifyCredentials } from '@/features/auth/service';
import { loginSchema } from '@/features/auth/schema';

declare module 'next-auth' {
  interface User { isAdmin?: boolean; locale?: string }
  interface Session extends DefaultSession {
    user: DefaultSession['user'] & { id: string; isAdmin: boolean; locale: string };
  }
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: PrismaAdapter(prisma),
  secret: env.NEXTAUTH_SECRET,
  session: { strategy: 'database', maxAge: 30 * 24 * 60 * 60, updateAge: 24 * 60 * 60 },
  pages: { signIn: '/login' },
  providers: [
    Credentials({
      credentials: { email: {}, password: {} },
      async authorize(raw) {
        const parsed = loginSchema.safeParse(raw);
        if (!parsed.success) return null;
        const result = await verifyCredentials(parsed.data.email, parsed.data.password);
        if (result.kind !== 'ok') {
          // Encode status in the error so the client can show a specific message.
          if (result.kind === 'status') throw new Error(`STATUS:${result.status}`);
          throw new Error('STATUS:invalid');
        }
        return {
          id: result.user.id,
          email: result.user.email,
          name: result.user.name,
          isAdmin: result.user.isAdmin,
          locale: result.user.locale,
        };
      },
    }),
  ],
  callbacks: {
    async session({ session, user }) {
      session.user.id = user.id;
      // @ts-expect-error Prisma User is in scope of the adapter
      session.user.isAdmin = Boolean((user as { isAdmin?: boolean }).isAdmin);
      // @ts-expect-error same
      session.user.locale = (user as { locale?: string }).locale ?? 'es';
      return session;
    },
  },
});
```

- [ ] **Step 5: `src/app/api/auth/[...nextauth]/route.ts`**

```ts
import { handlers } from '@/lib/auth';

export const { GET, POST } = handlers;
```

- [ ] **Step 6: Commit (this unblocks the Task 10 files too)**

```bash
git add src/features/auth src/lib/auth.ts src/app/api tests/unit/auth-schema.test.ts src/components/layout src/app/layout.tsx
git commit -m "feat: auth.js credentials provider + signup/login schemas and service"
```

---

## Task 13: Signup server action + page

**Files:**
- Create: `src/features/auth/actions.ts`, `src/app/(auth)/signup/page.tsx`, `src/app/(auth)/signup/SignupForm.tsx`

- [ ] **Step 1: `actions.ts`**

```ts
'use server';

import { redirect } from 'next/navigation';
import { prisma } from '@/lib/db';
import { env } from '@/lib/env';
import { sendEmail } from '@/lib/email';
import {
  newSignupAdminEmail,
  signupAcknowledgementEmail,
} from '@/lib/email-templates';
import { signupSchema } from './schema';
import { createPendingUser } from './service';

export type SignupResult =
  | { ok: true }
  | { ok: false; code: 'invalid' | 'duplicate' | 'error'; fieldErrors?: Record<string, string[]> };

export async function signupAction(formData: FormData): Promise<SignupResult> {
  const parsed = signupSchema.safeParse({
    name: formData.get('name'),
    email: formData.get('email'),
    phone: formData.get('phone'),
    address: formData.get('address') ?? '',
    password: formData.get('password'),
  });
  if (!parsed.success) {
    return { ok: false, code: 'invalid', fieldErrors: parsed.error.flatten().fieldErrors };
  }

  const existing = await prisma.user.findUnique({ where: { email: parsed.data.email } });
  if (existing) return { ok: false, code: 'duplicate' };

  let user;
  try {
    user = await createPendingUser(parsed.data);
  } catch {
    return { ok: false, code: 'error' };
  }

  const admins = await prisma.user.findMany({
    where: { isAdmin: true, status: 'approved' },
    select: { email: true },
  });

  const ack = signupAcknowledgementEmail({ name: user.name });
  const alert = newSignupAdminEmail({
    userName: user.name,
    userEmail: user.email,
    approvalUrl: `${env.APP_URL}/admin/users/${user.id}`,
  });

  await Promise.allSettled([
    sendEmail({ to: user.email, ...ack }),
    admins.length
      ? sendEmail({ to: admins.map((a) => a.email), ...alert })
      : Promise.resolve(),
  ]);

  redirect('/signup?sent=1');
}
```

- [ ] **Step 2: `SignupForm.tsx`**

```tsx
'use client';

import { useFormStatus } from 'react-dom';
import { useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { Button } from '@/components/ui/Button';
import { signupAction } from '@/features/auth/actions';

function Submit() {
  const { pending } = useFormStatus();
  const t = useTranslations('auth.signup');
  return (
    <Button type="submit" disabled={pending} className="w-full">
      {t('submit')}
    </Button>
  );
}

export function SignupForm() {
  const t = useTranslations('auth.signup');
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  return (
    <form
      className="flex flex-col gap-4"
      action={(fd) => {
        startTransition(async () => {
          const r = await signupAction(fd);
          if (r.ok === false) {
            if (r.fieldErrors) setErrors(r.fieldErrors);
            if (r.code === 'duplicate') setBanner('Ya existe una cuenta con ese correo.');
            if (r.code === 'error') setBanner('Algo falló. Intentá de nuevo.');
          }
        });
      }}
    >
      {banner && (
        <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{banner}</p>
      )}

      <Field id="name" label={t('name')} error={errors.name?.[0]}>
        <Input id="name" name="name" required autoComplete="name" />
      </Field>
      <Field id="email" label={t('email')} error={errors.email?.[0]}>
        <Input id="email" name="email" type="email" required autoComplete="email" />
      </Field>
      <Field id="phone" label={t('phone')} error={errors.phone?.[0]}>
        <Input id="phone" name="phone" required autoComplete="tel" inputMode="tel" />
      </Field>
      <Field id="address" label={t('address')} hint={t('addressHint')} error={errors.address?.[0]}>
        <Input id="address" name="address" autoComplete="street-address" />
      </Field>
      <Field id="password" label={t('password')} hint={t('passwordHint')} error={errors.password?.[0]}>
        <PasswordInput id="password" name="password" required minLength={8} autoComplete="new-password" />
      </Field>

      <Submit />
    </form>
  );
}
```

- [ ] **Step 3: `page.tsx`**

```tsx
import { getTranslations } from 'next-intl/server';
import { SignupForm } from './SignupForm';

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ sent?: string }> }) {
  const t = await getTranslations('auth.signup');
  const { sent } = await searchParams;

  if (sent) {
    return (
      <main className="mx-auto max-w-md px-4 py-10">
        <h1 className="text-2xl font-bold">{t('title')}</h1>
        <p className="mt-4 rounded-lg bg-mint-soft p-4 text-primary">{t('success')}</p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-md px-4 py-10">
      <h1 className="mb-6 text-2xl font-bold">{t('title')}</h1>
      <SignupForm />
    </main>
  );
}
```

- [ ] **Step 4: Manual verification**

```bash
docker compose up -d db
npm run dev
```

Visit http://localhost:3000/signup. Fill the form with a real-looking email. Expected: success banner. The SMTP call will log a nodemailer error to the console (no real SMTP in dev) — that's acceptable for now; the row in `users` is what matters.

Open Prisma Studio:

```bash
npx prisma studio
```

Verify a new row exists in `users` with `status = 'pending'`.

- [ ] **Step 5: Commit**

```bash
git add src/features/auth/actions.ts src/app/\(auth\)
git commit -m "feat: signup flow (creates pending user, notifies admins)"
```

---

## Task 14: Login page

**Files:**
- Create: `src/app/(auth)/login/page.tsx`, `src/app/(auth)/login/LoginForm.tsx`

- [ ] **Step 1: `LoginForm.tsx`**

```tsx
'use client';

import { useState, useTransition } from 'react';
import { signIn } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { Button } from '@/components/ui/Button';

export function LoginForm() {
  const t = useTranslations('auth.login');
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(async () => {
          const res = await signIn('credentials', {
            email: String(fd.get('email') ?? ''),
            password: String(fd.get('password') ?? ''),
            redirect: false,
          });
          if (res?.error) {
            const marker = res.error.match(/STATUS:(\w+)/)?.[1] ?? 'invalid';
            const map: Record<string, string> = {
              invalid: t('errors.invalid'),
              pending: t('errors.pending'),
              rejected: t('errors.rejected'),
              deleted: t('errors.deleted'),
            };
            setError(map[marker] ?? t('errors.invalid'));
            return;
          }
          router.push('/');
          router.refresh();
        });
      }}
    >
      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      <Field id="email" label={t('email')}>
        <Input id="email" name="email" type="email" autoComplete="email" required />
      </Field>
      <Field id="password" label={t('password')}>
        <PasswordInput id="password" name="password" autoComplete="current-password" required />
      </Field>
      <Button type="submit" className="w-full">{t('submit')}</Button>
    </form>
  );
}
```

- [ ] **Step 2: `page.tsx`**

```tsx
import { getTranslations } from 'next-intl/server';
import { LoginForm } from './LoginForm';

export default async function LoginPage() {
  const t = await getTranslations('auth.login');
  return (
    <main className="mx-auto max-w-md px-4 py-10">
      <h1 className="mb-6 text-2xl font-bold">{t('title')}</h1>
      <LoginForm />
    </main>
  );
}
```

- [ ] **Step 3: Commit**

```bash
git add src/app/\(auth\)/login
git commit -m "feat: login page with status-specific errors"
```

---

## Task 15: Audit helper

**Files:**
- Create: `src/lib/audit.ts`
- Test: `tests/unit/audit.test.ts`, extend `tests/setup.ts`

- [ ] **Step 1: Extend `tests/setup.ts` to spin up Postgres via testcontainers**

Replace `tests/setup.ts`:

```ts
import { PostgreSqlContainer, StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { execSync } from 'node:child_process';
import { beforeAll, afterAll } from 'vitest';

let container: StartedPostgreSqlContainer | null = null;

export const dbUrlHolder: { url: string } = { url: '' };

beforeAll(async () => {
  if (process.env.SKIP_DB) return;
  container = await new PostgreSqlContainer('postgres:16-alpine').start();
  dbUrlHolder.url = container.getConnectionUri();
  process.env.DATABASE_URL = dbUrlHolder.url;
  execSync('npx prisma migrate deploy', { stdio: 'inherit', env: process.env });
}, 120_000);

afterAll(async () => {
  await container?.stop();
});
```

(Unit-only tests can opt out by exporting `SKIP_DB=1` in their per-file env.)

- [ ] **Step 2: Failing test**

`tests/unit/audit.test.ts`:

```ts
import { describe, it, expect, beforeEach } from 'vitest';
import { prisma } from '@/lib/db';
import { withAudit } from '@/lib/audit';

describe('withAudit', () => {
  beforeEach(async () => {
    await prisma.adminAction.deleteMany();
    await prisma.user.deleteMany();
  });

  it('writes an AdminAction row in the same transaction as the callback', async () => {
    const admin = await prisma.user.create({
      data: { email: 'a@a.a', passwordHash: 'x', name: 'A', phone: '1', isAdmin: true, status: 'approved' },
    });
    const target = await prisma.user.create({
      data: { email: 't@t.t', passwordHash: 'x', name: 'T', phone: '1', status: 'pending' },
    });

    const returned = await withAudit(
      { adminId: admin.id, action: 'approved_user', targetType: 'user', targetId: target.id },
      async (tx) => {
        const before = await tx.user.findUniqueOrThrow({ where: { id: target.id } });
        const updated = await tx.user.update({ where: { id: target.id }, data: { status: 'approved' } });
        return { result: updated, snapshot: { email: before.email, name: before.name } };
      },
    );
    expect(returned.status).toBe('approved');

    const actions = await prisma.adminAction.findMany();
    expect(actions).toHaveLength(1);
    expect(actions[0]!.action).toBe('approved_user');
    expect(actions[0]!.snapshotJson).toEqual({ email: 't@t.t', name: 'T' });
  });

  it('rolls back both when the callback throws', async () => {
    const admin = await prisma.user.create({
      data: { email: 'b@b.b', passwordHash: 'x', name: 'B', phone: '1', isAdmin: true, status: 'approved' },
    });
    const target = await prisma.user.create({
      data: { email: 'u@u.u', passwordHash: 'x', name: 'U', phone: '1', status: 'pending' },
    });

    await expect(
      withAudit(
        { adminId: admin.id, action: 'approved_user', targetType: 'user', targetId: target.id },
        async () => { throw new Error('boom'); },
      ),
    ).rejects.toThrow('boom');

    expect(await prisma.adminAction.count()).toBe(0);
    const t = await prisma.user.findUniqueOrThrow({ where: { id: target.id } });
    expect(t.status).toBe('pending');
  });
});
```

Run: `npm test -- tests/unit/audit.test.ts` — FAIL (no `@/lib/audit`).

- [ ] **Step 3: `src/lib/audit.ts`**

```ts
import { prisma } from './db';
import type { Prisma, AdminActionType, AdminActionTarget } from '@prisma/client';

type Entry = {
  adminId: string;
  action: AdminActionType;
  targetType: AdminActionTarget;
  targetId: string | null;
  notes?: string | null;
};

export type AuditReturn<T> = {
  result: T;
  snapshot: Prisma.InputJsonValue;
  notes?: string | null;
};

export async function withAudit<T>(
  entry: Entry,
  fn: (tx: Prisma.TransactionClient) => Promise<AuditReturn<T>>,
): Promise<T> {
  return prisma.$transaction(async (tx) => {
    const out = await fn(tx);
    await tx.adminAction.create({
      data: {
        adminId: entry.adminId,
        action: entry.action,
        targetType: entry.targetType,
        targetId: entry.targetId,
        snapshotJson: out.snapshot,
        notes: out.notes ?? entry.notes ?? null,
      },
    });
    return out.result;
  });
}
```

Run tests — PASS.

- [ ] **Step 4: Commit**

```bash
git add src/lib/audit.ts tests/unit/audit.test.ts tests/setup.ts
git commit -m "feat: transactional admin audit helper"
```

---

## Task 16: Rate limit helper

**Files:**
- Create: `src/lib/rate-limit.ts`
- Test: `tests/unit/rate-limit.test.ts`

- [ ] **Step 1: Failing test**

```ts
import { describe, it, expect, vi } from 'vitest';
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
```

Run: `SKIP_DB=1 npm test -- tests/unit/rate-limit.test.ts` — FAIL.

- [ ] **Step 2: `src/lib/rate-limit.ts`**

```ts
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
};
```

Run tests — PASS.

- [ ] **Step 3: Wire the signup limiter**

Prepend in `src/features/auth/actions.ts` (after the imports, before the body of `signupAction`):

```ts
import { headers } from 'next/headers';
import { limiters } from '@/lib/rate-limit';

// ... inside signupAction, before the schema parse:
const h = await headers();
const ip = h.get('x-forwarded-for')?.split(',')[0]?.trim() || h.get('x-real-ip') || 'unknown';
const gate = limiters.signup.check(ip);
if (!gate.allowed) return { ok: false, code: 'error' };
```

- [ ] **Step 4: Commit**

```bash
git add src/lib/rate-limit.ts tests/unit/rate-limit.test.ts src/features/auth/actions.ts
git commit -m "feat: in-memory rate limiter + signup gate"
```

---

## Task 17: Admin guard + admin layout

**Files:**
- Create: `src/app/admin/layout.tsx`, `src/app/admin/page.tsx`
- Modify: `src/middleware.ts`

- [ ] **Step 1: Update middleware**

Replace `src/middleware.ts`:

```ts
import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';

export default auth((req) => {
  const { pathname } = req.nextUrl;
  if (!pathname.startsWith('/admin')) return NextResponse.next();

  if (!req.auth?.user) {
    const url = req.nextUrl.clone();
    url.pathname = '/login';
    url.searchParams.set('next', pathname);
    return NextResponse.redirect(url);
  }
  if (!req.auth.user.isAdmin) {
    return NextResponse.redirect(new URL('/', req.url));
  }
  return NextResponse.next();
});

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico).*)'],
};
```

- [ ] **Step 2: `src/app/admin/layout.tsx`**

```tsx
import { ReactNode } from 'react';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const t = await getTranslations('admin');
  return (
    <div className="mx-auto grid max-w-6xl gap-6 px-4 py-8 md:grid-cols-[220px_1fr]">
      <aside className="flex flex-col gap-2 text-sm">
        <p className="mb-2 font-semibold uppercase tracking-wider text-text-muted">{t('dashboard.title')}</p>
        <Link href="/admin" className="hover:text-primary">Dashboard</Link>
        <Link href="/admin/users" className="hover:text-primary">{t('dashboard.users')}</Link>
      </aside>
      <section>{children}</section>
    </div>
  );
}
```

- [ ] **Step 3: `src/app/admin/page.tsx`**

```tsx
import { prisma } from '@/lib/db';
import { getTranslations } from 'next-intl/server';

export default async function AdminDashboardPage() {
  const t = await getTranslations('admin.dashboard');
  const [pending, approved, total] = await Promise.all([
    prisma.user.count({ where: { status: 'pending' } }),
    prisma.user.count({ where: { status: 'approved' } }),
    prisma.user.count(),
  ]);
  return (
    <main>
      <h1 className="mb-6 text-2xl font-bold">{t('title')}</h1>
      <dl className="grid grid-cols-2 gap-4 md:grid-cols-3">
        <Stat label={t('pending')} value={pending} emphasis={pending > 0} />
        <Stat label={t('users')} value={approved} />
        <Stat label="Total" value={total} />
      </dl>
    </main>
  );
}

function Stat({ label, value, emphasis }: { label: string; value: number; emphasis?: boolean }) {
  return (
    <div className={`rounded-lg bg-surface p-4 shadow-sm ${emphasis ? 'border-l-4 border-primary' : ''}`}>
      <dt className="text-xs uppercase tracking-wider text-text-muted">{label}</dt>
      <dd className="mt-1 text-2xl font-bold">{value}</dd>
    </div>
  );
}
```

- [ ] **Step 4: Commit**

```bash
git add src/middleware.ts src/app/admin
git commit -m "feat: admin layout + dashboard, middleware guard"
```

---

## Task 18: Admin users list + queries

**Files:**
- Create: `src/features/admin/users/queries.ts`, `src/app/admin/users/page.tsx`

- [ ] **Step 1: `queries.ts`**

```ts
import { prisma } from '@/lib/db';
import type { UserStatus } from '@prisma/client';

export function listUsers(opts: { status?: UserStatus } = {}) {
  return prisma.user.findMany({
    where: opts.status ? { status: opts.status } : undefined,
    orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
    select: {
      id: true, email: true, name: true, phone: true, status: true,
      isAdmin: true, createdAt: true, approvedAt: true,
    },
  });
}

export function getUserDetail(id: string) {
  return prisma.user.findUnique({
    where: { id },
    select: {
      id: true, email: true, name: true, phone: true, address: true,
      status: true, isAdmin: true, createdAt: true, approvedAt: true,
      approvedBy: { select: { id: true, name: true } },
    },
  });
}
```

- [ ] **Step 2: `src/app/admin/users/page.tsx`**

```tsx
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { listUsers } from '@/features/admin/users/queries';
import type { UserStatus } from '@prisma/client';

export default async function AdminUsersPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams;
  const statusFilter = isStatus(status) ? status : undefined;
  const users = await listUsers({ status: statusFilter });
  const t = await getTranslations('admin.users');

  return (
    <main>
      <h1 className="mb-4 text-2xl font-bold">{t('title')}</h1>
      <div className="mb-4 flex gap-2 text-sm">
        <FilterLink href="/admin/users" active={!statusFilter}>Todos</FilterLink>
        <FilterLink href="/admin/users?status=pending" active={statusFilter === 'pending'}>{t('status.pending')}</FilterLink>
        <FilterLink href="/admin/users?status=approved" active={statusFilter === 'approved'}>{t('status.approved')}</FilterLink>
        <FilterLink href="/admin/users?status=rejected" active={statusFilter === 'rejected'}>{t('status.rejected')}</FilterLink>
      </div>
      <table className="w-full border-collapse text-sm">
        <thead className="text-left text-text-muted">
          <tr><th className="py-2">Nombre</th><th>Email</th><th>Estado</th><th>Creado</th></tr>
        </thead>
        <tbody>
          {users.map((u) => (
            <tr key={u.id} className="border-t border-text-muted/10">
              <td className="py-2">
                <Link href={`/admin/users/${u.id}`} className="font-medium hover:text-primary">{u.name}</Link>
                {u.isAdmin && <span className="ml-2 rounded-full bg-mint-soft px-2 py-0.5 text-xs text-primary">admin</span>}
              </td>
              <td>{u.email}</td>
              <td>
                <span className={`rounded-full px-2 py-0.5 text-xs ${u.status === 'pending' ? 'bg-yellow-100 text-yellow-900' : 'bg-mint-soft text-primary'}`}>
                  {t(`status.${u.status}`)}
                </span>
              </td>
              <td className="text-text-muted">{u.createdAt.toLocaleDateString('es-ES')}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}

function FilterLink({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link href={href} className={`rounded-full px-3 py-1 ${active ? 'bg-primary text-primary-fg' : 'bg-surface text-text hover:bg-mint-soft'}`}>
      {children}
    </Link>
  );
}

function isStatus(v: string | undefined): v is UserStatus {
  return v === 'pending' || v === 'approved' || v === 'rejected' || v === 'deleted';
}
```

- [ ] **Step 3: Commit**

```bash
git add src/features/admin/users/queries.ts src/app/admin/users/page.tsx
git commit -m "feat: admin users list with status filters"
```

---

## Task 19: Admin users detail + actions

**Files:**
- Create: `src/features/admin/users/service.ts`, `src/features/admin/users/actions.ts`, `src/app/admin/users/[id]/page.tsx`
- Test: `tests/integration/admin-user-actions.test.ts`

- [ ] **Step 1: Failing integration test**

```ts
import { describe, it, expect, beforeEach } from 'vitest';
import { prisma } from '@/lib/db';
import { approveUser, rejectUser, promoteToAdmin, demoteFromAdmin, deleteUser } from '@/features/admin/users/service';

async function makeAdmin() {
  return prisma.user.create({
    data: { email: `a+${Math.random()}@a.a`, passwordHash: 'x', name: 'Admin', phone: '1', isAdmin: true, status: 'approved' },
  });
}

async function makePending() {
  return prisma.user.create({
    data: { email: `u+${Math.random()}@u.u`, passwordHash: 'x', name: 'User', phone: '1', status: 'pending' },
  });
}

describe('admin user service', () => {
  beforeEach(async () => {
    await prisma.adminAction.deleteMany();
    await prisma.user.deleteMany();
  });

  it('approves and audits', async () => {
    const admin = await makeAdmin();
    const u = await makePending();
    await approveUser({ adminId: admin.id, userId: u.id });
    const reread = await prisma.user.findUniqueOrThrow({ where: { id: u.id } });
    expect(reread.status).toBe('approved');
    expect(reread.approvedById).toBe(admin.id);
    const a = await prisma.adminAction.findFirstOrThrow();
    expect(a.action).toBe('approved_user');
  });

  it('rejects and audits', async () => {
    const admin = await makeAdmin();
    const u = await makePending();
    await rejectUser({ adminId: admin.id, userId: u.id, note: 'spam' });
    expect((await prisma.user.findUniqueOrThrow({ where: { id: u.id } })).status).toBe('rejected');
    const a = await prisma.adminAction.findFirstOrThrow();
    expect(a.action).toBe('rejected_user');
    expect(a.notes).toBe('spam');
  });

  it('promotes, demotes, soft-deletes', async () => {
    const admin = await makeAdmin();
    const u = await makePending();
    await approveUser({ adminId: admin.id, userId: u.id });
    await promoteToAdmin({ adminId: admin.id, userId: u.id });
    expect((await prisma.user.findUniqueOrThrow({ where: { id: u.id } })).isAdmin).toBe(true);
    await demoteFromAdmin({ adminId: admin.id, userId: u.id });
    expect((await prisma.user.findUniqueOrThrow({ where: { id: u.id } })).isAdmin).toBe(false);
    await deleteUser({ adminId: admin.id, userId: u.id });
    const reread = await prisma.user.findUniqueOrThrow({ where: { id: u.id } });
    expect(reread.status).toBe('deleted');
    expect(reread.email.startsWith('deleted-')).toBe(true);
  });
});
```

Run: `npm test -- tests/integration/admin-user-actions.test.ts` — FAIL (no service yet).

- [ ] **Step 2: `service.ts`**

```ts
import { withAudit } from '@/lib/audit';
import { sendEmail } from '@/lib/email';
import { accountApprovedEmail, accountRejectedEmail } from '@/lib/email-templates';
import { env } from '@/lib/env';
import type { User } from '@prisma/client';

type Args = { adminId: string; userId: string };

export async function approveUser({ adminId, userId }: Args): Promise<User> {
  const updated = await withAudit(
    { adminId, action: 'approved_user', targetType: 'user', targetId: userId },
    async (tx) => {
      const before = await tx.user.findUniqueOrThrow({ where: { id: userId } });
      const result = await tx.user.update({
        where: { id: userId },
        data: { status: 'approved', approvedAt: new Date(), approvedById: adminId },
      });
      return { result, snapshot: { email: before.email, name: before.name } };
    },
  );
  await sendEmail({
    to: updated.email,
    ...accountApprovedEmail({ name: updated.name, loginUrl: `${env.APP_URL}/login` }),
  }).catch(() => {/* transport logs */});
  return updated;
}

export async function rejectUser({ adminId, userId, note }: Args & { note?: string }): Promise<User> {
  const updated = await withAudit(
    { adminId, action: 'rejected_user', targetType: 'user', targetId: userId, notes: note ?? null },
    async (tx) => {
      const before = await tx.user.findUniqueOrThrow({ where: { id: userId } });
      const result = await tx.user.update({ where: { id: userId }, data: { status: 'rejected' } });
      return { result, snapshot: { email: before.email, name: before.name } };
    },
  );
  await sendEmail({
    to: updated.email,
    ...accountRejectedEmail({ name: updated.name, note }),
  }).catch(() => {});
  return updated;
}

export async function promoteToAdmin({ adminId, userId }: Args): Promise<User> {
  return withAudit(
    { adminId, action: 'promoted_admin', targetType: 'user', targetId: userId },
    async (tx) => {
      const before = await tx.user.findUniqueOrThrow({ where: { id: userId } });
      const result = await tx.user.update({ where: { id: userId }, data: { isAdmin: true } });
      return { result, snapshot: { email: before.email, previouslyAdmin: before.isAdmin } };
    },
  );
}

export async function demoteFromAdmin({ adminId, userId }: Args): Promise<User> {
  return withAudit(
    { adminId, action: 'demoted_admin', targetType: 'user', targetId: userId },
    async (tx) => {
      const before = await tx.user.findUniqueOrThrow({ where: { id: userId } });
      const result = await tx.user.update({ where: { id: userId }, data: { isAdmin: false } });
      return { result, snapshot: { email: before.email, previouslyAdmin: before.isAdmin } };
    },
  );
}

export async function deleteUser({ adminId, userId }: Args): Promise<User> {
  return withAudit(
    { adminId, action: 'deleted_user', targetType: 'user', targetId: userId },
    async (tx) => {
      const before = await tx.user.findUniqueOrThrow({ where: { id: userId } });
      const anon = `deleted-${crypto.randomUUID()}@local`;
      const result = await tx.user.update({
        where: { id: userId },
        data: { status: 'deleted', email: anon, isAdmin: false },
      });
      await tx.listing.updateMany({ where: { ownerId: userId }, data: { state: 'hidden' } });
      return { result, snapshot: { email: before.email, name: before.name, phone: before.phone } };
    },
  );
}
```

- [ ] **Step 3: `actions.ts`**

```ts
'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import * as svc from './service';

function adminId(session: Awaited<ReturnType<typeof auth>>): string {
  if (!session?.user?.isAdmin) throw new Error('forbidden');
  return session.user.id;
}

export async function approveUserAction(userId: string) {
  const session = await auth();
  await svc.approveUser({ adminId: adminId(session), userId });
  revalidatePath('/admin/users');
  revalidatePath(`/admin/users/${userId}`);
}
export async function rejectUserAction(userId: string, note?: string) {
  const session = await auth();
  await svc.rejectUser({ adminId: adminId(session), userId, note });
  revalidatePath('/admin/users');
  revalidatePath(`/admin/users/${userId}`);
}
export async function promoteAction(userId: string) {
  const session = await auth();
  await svc.promoteToAdmin({ adminId: adminId(session), userId });
  revalidatePath(`/admin/users/${userId}`);
}
export async function demoteAction(userId: string) {
  const session = await auth();
  await svc.demoteFromAdmin({ adminId: adminId(session), userId });
  revalidatePath(`/admin/users/${userId}`);
}
export async function deleteUserAction(userId: string) {
  const session = await auth();
  await svc.deleteUser({ adminId: adminId(session), userId });
  redirect('/admin/users');
}
```

- [ ] **Step 4: `src/app/admin/users/[id]/page.tsx`**

```tsx
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { Button } from '@/components/ui/Button';
import { getUserDetail } from '@/features/admin/users/queries';
import {
  approveUserAction, rejectUserAction, promoteAction, demoteAction, deleteUserAction,
} from '@/features/admin/users/actions';

export default async function AdminUserDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getUserDetail(id);
  if (!user) notFound();
  const t = await getTranslations('admin.users');

  return (
    <main>
      <h1 className="mb-2 text-2xl font-bold">{user.name}</h1>
      <p className="text-text-muted">{user.email} · {user.phone}</p>
      {user.address && <p className="text-text-muted">{user.address}</p>}
      <p className="mt-2 text-sm">
        Estado: <span className="font-medium">{t(`status.${user.status}`)}</span>
        {user.isAdmin && <span className="ml-2 rounded-full bg-mint-soft px-2 py-0.5 text-xs text-primary">admin</span>}
      </p>

      <div className="mt-6 flex flex-wrap gap-3">
        {user.status === 'pending' && (
          <>
            <form action={async () => { 'use server'; await approveUserAction(user.id); }}>
              <Button>{t('actions.approve')}</Button>
            </form>
            <form action={async () => { 'use server'; await rejectUserAction(user.id); }}>
              <Button variant="secondary">{t('actions.reject')}</Button>
            </form>
          </>
        )}
        {user.status === 'approved' && !user.isAdmin && (
          <form action={async () => { 'use server'; await promoteAction(user.id); }}>
            <Button variant="secondary">{t('actions.promote')}</Button>
          </form>
        )}
        {user.isAdmin && (
          <form action={async () => { 'use server'; await demoteAction(user.id); }}>
            <Button variant="secondary">{t('actions.demote')}</Button>
          </form>
        )}
        {user.status !== 'deleted' && (
          <form action={async () => { 'use server'; await deleteUserAction(user.id); }}>
            <Button variant="danger">{t('actions.delete')}</Button>
          </form>
        )}
      </div>
    </main>
  );
}
```

- [ ] **Step 5: Run integration tests**

```bash
npm test -- tests/integration/admin-user-actions.test.ts
```

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/features/admin/users src/app/admin/users/[id] tests/integration/admin-user-actions.test.ts
git commit -m "feat: admin user actions (approve/reject/promote/demote/delete) with audit"
```

---

## Task 20: Terms + Privacy + Home placeholder

**Files:**
- Create: `src/app/terms/page.tsx`, `src/app/privacy/page.tsx`
- Modify: `src/app/page.tsx`

- [ ] **Step 1: `terms/page.tsx`**

```tsx
export default function TermsPage() {
  return (
    <main className="prose mx-auto max-w-3xl px-4 py-10">
      <h1>Términos y condiciones</h1>
      <p>Texto pendiente de redacción. Este es el marco legal del uso del sitio.</p>
    </main>
  );
}
```

- [ ] **Step 2: `privacy/page.tsx`**

```tsx
export default function PrivacyPage() {
  return (
    <main className="prose mx-auto max-w-3xl px-4 py-10">
      <h1>Política de privacidad</h1>
      <p>Texto pendiente de redacción. Explicá qué datos guardás y por qué.</p>
    </main>
  );
}
```

- [ ] **Step 3: Update home placeholder**

Replace `src/app/page.tsx`:

```tsx
import { getTranslations } from 'next-intl/server';

export default async function HomePage() {
  const t = await getTranslations('app');
  return (
    <main className="mx-auto max-w-4xl px-4 py-10">
      <h1 className="text-3xl font-bold">{t('name')}</h1>
      <p className="mt-2 text-text-muted">{t('tagline')}</p>
      <p className="mt-10 rounded-lg bg-mint-soft p-6 text-primary">
        Las publicaciones llegan pronto. Por ahora, podés crear tu cuenta y esperar la aprobación.
      </p>
    </main>
  );
}
```

- [ ] **Step 4: Commit**

```bash
git add src/app/terms src/app/privacy src/app/page.tsx
git commit -m "feat: terms, privacy, home placeholder"
```

---

## Task 21: Global error boundary + 404

**Files:**
- Create: `src/app/error.tsx`, `src/app/not-found.tsx`

- [ ] **Step 1: `error.tsx`**

```tsx
'use client';

import { useEffect } from 'react';
import { useTranslations } from 'next-intl';

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useTranslations('errors');
  useEffect(() => { console.error(error); }, [error]);
  return (
    <main className="mx-auto max-w-md px-4 py-10 text-center">
      <h1 className="mb-2 text-2xl font-bold">¡Ups!</h1>
      <p className="text-text-muted">{t('generic')}</p>
      <button onClick={reset} className="mt-6 rounded-lg bg-primary px-4 py-2 text-primary-fg font-semibold">
        Volver a intentar
      </button>
    </main>
  );
}
```

- [ ] **Step 2: `not-found.tsx`**

```tsx
import { getTranslations } from 'next-intl/server';

export default async function NotFoundPage() {
  const t = await getTranslations('errors');
  return (
    <main className="mx-auto max-w-md px-4 py-10 text-center">
      <h1 className="mb-2 text-2xl font-bold">404</h1>
      <p className="text-text-muted">{t('notFound')}</p>
    </main>
  );
}
```

- [ ] **Step 3: Commit**

```bash
git add src/app/error.tsx src/app/not-found.tsx
git commit -m "feat: global error boundary and 404"
```

---

## Task 22: Seed script (first admin bootstrap)

**Files:**
- Create: `prisma/seed.ts`

- [ ] **Step 1: Write seed**

```ts
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const email = process.env.BOOTSTRAP_ADMIN_EMAIL;
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;
  const name = process.env.BOOTSTRAP_ADMIN_NAME ?? 'Admin';
  const phone = process.env.BOOTSTRAP_ADMIN_PHONE ?? '000000000';

  if (!email || !password) {
    console.error('Set BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD');
    process.exit(1);
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    console.log(`Admin ${email} already exists (status=${existing.status}, isAdmin=${existing.isAdmin}).`);
    return;
  }

  await prisma.user.create({
    data: {
      email: email.toLowerCase().trim(),
      passwordHash: await bcrypt.hash(password, 12),
      name, phone, isAdmin: true, status: 'approved',
      approvedAt: new Date(),
    },
  });
  console.log(`Seeded first admin: ${email}`);
}

main().finally(() => prisma.$disconnect());
```

- [ ] **Step 2: Smoke-run locally**

```bash
BOOTSTRAP_ADMIN_EMAIL=admin@local BOOTSTRAP_ADMIN_PASSWORD=changeme12 npm run prisma:seed
```

Expected: "Seeded first admin: admin@local". Running again prints "already exists".

- [ ] **Step 3: Log in and verify**

```bash
npm run dev
```

Visit `/login`, sign in as `admin@local` / `changeme12`. You should see the "Administración" link in the header. Visit `/admin` — dashboard renders, count of pending=0.

- [ ] **Step 4: Commit**

```bash
git add prisma/seed.ts
git commit -m "feat: seed script for bootstrap admin"
```

---

## Task 23: Integration test — end-to-end auth flow

**Files:**
- Create: `tests/integration/signup-approval-login.test.ts`

- [ ] **Step 1: Write the test**

```ts
import { describe, it, expect, beforeEach } from 'vitest';
import { prisma } from '@/lib/db';
import bcrypt from 'bcryptjs';
import { signupSchema } from '@/features/auth/schema';
import { createPendingUser, verifyCredentials } from '@/features/auth/service';
import { approveUser } from '@/features/admin/users/service';

describe('signup → approval → login', () => {
  beforeEach(async () => {
    await prisma.adminAction.deleteMany();
    await prisma.user.deleteMany();
  });

  it('creates a pending user, rejects login, admin approves, login succeeds', async () => {
    const admin = await prisma.user.create({
      data: { email: 'admin@a.a', passwordHash: await bcrypt.hash('x', 10), name: 'Admin', phone: '0', isAdmin: true, status: 'approved' },
    });

    const parsed = signupSchema.parse({
      name: 'María', email: 'maria@m.m', phone: '600', address: '', password: 'correcthorse',
    });
    const user = await createPendingUser(parsed);
    expect(user.status).toBe('pending');

    const tryPending = await verifyCredentials('maria@m.m', 'correcthorse');
    expect(tryPending.kind).toBe('status');
    if (tryPending.kind === 'status') expect(tryPending.status).toBe('pending');

    await approveUser({ adminId: admin.id, userId: user.id });

    const ok = await verifyCredentials('maria@m.m', 'correcthorse');
    expect(ok.kind).toBe('ok');
  });

  it('wrong password returns invalid', async () => {
    const u = await createPendingUser(signupSchema.parse({
      name: 'X', email: 'x@x.x', phone: '1', address: '', password: 'correcthorse',
    }));
    await prisma.user.update({ where: { id: u.id }, data: { status: 'approved' } });
    const r = await verifyCredentials('x@x.x', 'wrong');
    expect(r.kind).toBe('invalid');
  });
});
```

- [ ] **Step 2: Run**

```bash
npm test -- tests/integration/signup-approval-login.test.ts
```

Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add tests/integration/signup-approval-login.test.ts
git commit -m "test: signup → approval → login integration"
```

---

## Task 24: Playwright smoke test

**Files:**
- Create: `playwright.config.ts`, `tests/e2e/smoke.spec.ts`

- [ ] **Step 1: `playwright.config.ts`**

```ts
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 30_000,
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:3000',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npm run dev',
    port: 3000,
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
```

- [ ] **Step 2: Install browsers**

```bash
npx playwright install chromium
```

- [ ] **Step 3: Write the smoke test**

```ts
import { test, expect } from '@playwright/test';

test('home renders and signup form is reachable', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: /La Pizarrera/i })).toBeVisible();

  await page.getByRole('link', { name: /Crear cuenta/i }).click();
  await expect(page).toHaveURL(/\/signup$/);
  await expect(page.getByRole('heading', { name: /Crear cuenta/i })).toBeVisible();
});
```

- [ ] **Step 4: Run**

Ensure Postgres is up and `.env` points at `localhost:5432`:

```bash
docker compose up -d db
npm run test:e2e
```

Expected: 1 passed.

- [ ] **Step 5: Commit**

```bash
git add playwright.config.ts tests/e2e/smoke.spec.ts
git commit -m "test: playwright smoke (home + signup nav)"
```

---

## Task 25: README

**Files:**
- Create: `README.md`

- [ ] **Step 1: Write**

````markdown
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
````

- [ ] **Step 2: Commit**

```bash
git add README.md
git commit -m "docs: README with local dev and deploy instructions"
```

---

## Done

At this point:
- Docker compose boots `db`, runs `migrator`, starts `web`.
- A neighbour can sign up, receives an acknowledgement email (if SMTP set), all admins are notified.
- Admins see `/admin` with counts and `/admin/users` with status filters.
- Admins can approve/reject/promote/demote/soft-delete users; every action writes an `AdminAction` row inside the same transaction.
- Home page is a friendly placeholder until Plan 2 wires listings.

## Next plans (summary)

- **Plan 2 — Listings core.** `listings`, `listing_images`, multi-step create form, listing detail page, home grid with search/filter/sort, `/account`.
- **Plan 3 — Admin full features + reset flows.** External services, suggestions, reports, audit page, password reset, account self-edit/delete.
- **Plan 4 — Polish & ship.** Help hints pass, terms/privacy content, accessibility pass, production Dockerfile tuning.
