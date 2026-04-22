# Admin Queues — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Complete the moderation surface. Admins can add curated external services (plumbers, electricians nearby), triage neighbour-submitted provider suggestions, triage listing reports, and audit every administrative action. Neighbours can submit a provider suggestion or report a listing.

**Architecture:** All four features reuse the existing service/action/page layering already in place. External services go through a narrow admin-scoped extension of the existing `listings` table (the schema's `source='external'` path was reserved for this from Plan 1). Suggestions and reports each get their own service + admin queue + public entry point. The audit page is a read-only paginated query over `AdminAction` rows produced by `lib/audit.ts` (which every admin mutation already flows through). Nothing about this plan touches auth flows — Plan 3a handled those.

**Tech Stack:** Same as prior plans. Next.js 16 App Router, React 19, TypeScript, Tailwind v4, Prisma 5, PostgreSQL 16, Auth.js v5 (JWT sessions), next-intl v4, Zod, Vitest + testcontainers, Playwright.

**Spec reference:** `docs/superpowers/specs/2026-04-21-pizarrera-marketplace-design.md`
**Prior plans landed:** foundation-and-auth, listings-core, self-service.

---

## Plan 2 + Plan 3a followups addressed here

- **Plan 2 I2** (`rate-limit ordering in requestResetAction`) — Task 19.
- **Plan 3a I4** (`selfDeleteUser token-burn test gap`) — Task 19.

Not addressed (still queued): Plan 2 image-path ownership validation; Plan 4 will handle i18n-audit and a11y.

---

## Lessons from prior plans (reference while implementing)

- **Admin mutations MUST go through `lib/audit.ts::withAudit`.** It wraps a callback in a Prisma transaction and writes an `AdminAction` row. The callback returns `{ result, snapshot, notes? }`. Every new admin-side service function in this plan follows that pattern.
- **`AdminActionType` enum already has the values we need:** `created_external_service`, `edited_listing`, `deleted_listing`, `accepted_suggestion`, `rejected_suggestion`, `hid_listing_via_report`, `banned_user`, `dismissed_report`. Don't add new ones in this plan.
- **Admin guard** is the `src/proxy.ts` middleware. It already gates `/admin/*`. New admin pages don't need their own auth guard — but they DO need `export const dynamic = 'force-dynamic'` when they query the DB.
- **Castilian (tú-form) Spanish.** Every new string flows through `next-intl`.
- **Server actions for CSRF-safe mutations.** No raw form POSTs.
- **`requireSessionUserId()` helper pattern** — reuse for approved-only neighbour actions (`/suggest-provider`, `/listing/[id]/report`).
- **Admin actions should use a new `requireAdminId()` helper** — same idea, requires `isAdmin: true`.
- **`withAudit` writes the row atomically with your callback. Don't call it outside a mutation.**
- **Anonymous users** can still view listings, so the Report link on `/listing/[id]` should redirect to `/login` if unauthenticated.

---

## File structure (added by this plan)

```
src/
├─ features/
│  ├─ admin/
│  │  ├─ external-services/
│  │  │  ├─ schema.ts
│  │  │  ├─ service.ts                     # createExternalService, updateExternalService, deleteExternalService (with audit)
│  │  │  ├─ actions.ts
│  │  │  └─ queries.ts
│  │  ├─ suggestions/
│  │  │  ├─ service.ts                     # acceptSuggestion, rejectSuggestion (with audit)
│  │  │  ├─ actions.ts
│  │  │  └─ queries.ts
│  │  ├─ reports/
│  │  │  ├─ service.ts                     # resolveReport (hide / dismiss / ban) (with audit)
│  │  │  ├─ actions.ts
│  │  │  └─ queries.ts
│  │  ├─ audit/
│  │  │  └─ queries.ts                     # listAuditActions
│  │  └─ shared.ts                         # requireAdminId() helper
│  ├─ suggestions/
│  │  ├─ schema.ts
│  │  ├─ service.ts                        # createSuggestion (public)
│  │  └─ actions.ts                        # createSuggestionAction
│  └─ reports/
│     ├─ schema.ts
│     ├─ service.ts                        # createReport (public)
│     └─ actions.ts                        # createReportAction
├─ app/
│  ├─ admin/
│  │  ├─ external-services/
│  │  │  ├─ new/{page,NewExternalServiceForm}.tsx
│  │  │  └─ [id]/edit/{page,EditExternalServiceForm}.tsx
│  │  ├─ suggestions/
│  │  │  ├─ page.tsx
│  │  │  └─ [id]/page.tsx                  # detail + accept/reject
│  │  ├─ reports/
│  │  │  ├─ page.tsx
│  │  │  └─ [id]/page.tsx
│  │  ├─ audit/
│  │  │  └─ page.tsx
│  │  ├─ page.tsx                          # (modify) dashboard counts expanded
│  │  └─ layout.tsx                        # (modify) sidebar links
│  ├─ listing/
│  │  └─ [id]/
│  │     ├─ page.tsx                       # (modify) show Reportar link, external contact
│  │     └─ report/{page,ReportForm}.tsx   # public report form (auth required)
│  └─ suggest-provider/
│     ├─ page.tsx
│     └─ SuggestProviderForm.tsx
└─ components/
   └─ admin/
      └─ Pager.tsx                          # small helper for audit/queue pagination (stretch)

prisma/
└─ (no migrations — all tables already exist from Plan 1)

tests/
├─ unit/
│  ├─ external-service-schema.test.ts
│  ├─ suggestions-schema.test.ts
│  └─ reports-schema.test.ts
└─ integration/
   ├─ admin-external-services.test.ts
   ├─ admin-suggestions.test.ts
   ├─ admin-reports.test.ts
   └─ admin-audit-queries.test.ts
```

### File responsibilities

- `features/admin/*/service.ts` are the only places that perform admin mutations on these entities. They all flow through `withAudit`.
- `features/admin/*/queries.ts` are read-only; no audit.
- `features/{suggestions,reports}/service.ts` are the PUBLIC entry points (not under `admin/`). Creating a suggestion or report is not an admin action and does not write an `AdminAction` row.
- `features/admin/shared.ts` centralises `requireAdminId()` so every admin action uses the same check.

---

## Conventions

- **TDD** for services and schemas. UI gets manual verification via `npm run build`.
- **Per-task commits** with no Claude co-author.

---

## Task 1: `requireAdminId` helper + Plan 2 I2 followup

**Files:**
- Create: `src/features/admin/shared.ts`
- Modify: `src/features/auth/actions.ts` (reorder rate-limit check in `requestResetAction` — Plan 2 I2)
- Modify: `src/features/listings/actions.ts` (refactor `requireSessionUserId` to use the shared helper's partner function)

Actually this task does two unrelated things, splitting cleanly:

- [ ] **Step 1: Create `src/features/admin/shared.ts`**

```ts
import { auth } from '@/lib/auth';

// The auth.ts session callback zeroes session.user.id for users whose row is
// missing, not approved, or not is_admin. So a truthy id + isAdmin=true means
// "currently approved admin".
export async function requireAdminId(): Promise<string> {
  const session = await auth();
  if (!session?.user?.id || !session.user.isAdmin) throw new Error('forbidden');
  return session.user.id;
}
```

- [ ] **Step 2: Reorder rate-limit checks in `requestResetAction`** (Plan 2 I2)

In `src/features/auth/actions.ts`, find the `requestResetAction` function. The current order is:
1. Per-IP gate.
2. Schema parse.
3. Per-email gate (silent no-op).

Change to: schema parse first, then per-email gate, then per-IP gate. That way a flood against a single email consumes the per-email budget first and leaves the per-IP budget intact for legitimate users from the same NAT.

Replace the existing body of `requestResetAction` up to the "Always return ok" line:

```ts
  const parsed = requestResetSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: 'invalid' };

  // Per-email throttle first — prevents an attacker from burning the per-IP
  // budget by hammering one address.
  const perEmail = limiters.passwordReset.check(`reset:email:${parsed.data.email}`);
  if (!perEmail.allowed) return { ok: true }; // silent no-op

  const h = await headers();
  const ip = h.get('x-forwarded-for')?.split(',')[0]?.trim() || h.get('x-real-ip') || 'unknown';
  const gate = limiters.passwordReset.check(`reset:${ip}`);
  if (!gate.allowed) return { ok: false, code: 'rate_limited' };
```

Leave the rest of the function (the issue/email-send/return) unchanged.

- [ ] **Step 3: Commit**

```bash
git add src/features/admin/shared.ts src/features/auth/actions.ts
git commit -m "feat(admin): requireAdminId helper + reorder reset rate-limit"
```

---

## Task 2: External service schema

**Files:**
- Create: `src/features/admin/external-services/schema.ts`
- Test: `tests/unit/external-service-schema.test.ts`

- [ ] **Step 1: Failing test**

```ts
import { describe, it, expect } from 'vitest';
import { externalServiceSchema } from '@/features/admin/external-services/schema';

describe('externalServiceSchema', () => {
  const basePhoto = { path: 'uploads/2026/04/x.webp', sortOrder: 0 };
  const base = {
    title: 'Fontanería El Pino',
    description: 'Servicios de fontanería en la zona.',
    category: 'ELECTRICAL_PLUMBING',
    images: [basePhoto],
    contact: {
      name: 'Juan Pérez',
      phone: '600111222',
      email: 'juan@example.com',
      url: 'https://example.com',
    },
  };

  it('accepts a full valid record', () => {
    expect(externalServiceSchema.safeParse(base).success).toBe(true);
  });

  it('requires at least one contact channel (phone OR email OR url)', () => {
    const r = externalServiceSchema.safeParse({
      ...base,
      contact: { name: 'Juan Pérez', phone: '', email: '', url: '' },
    });
    expect(r.success).toBe(false);
  });

  it('accepts a record with only phone', () => {
    const r = externalServiceSchema.safeParse({
      ...base,
      contact: { name: 'Juan Pérez', phone: '600111222', email: '', url: '' },
    });
    expect(r.success).toBe(true);
  });

  it('rejects a product category', () => {
    const r = externalServiceSchema.safeParse({ ...base, category: 'FURNITURE' });
    expect(r.success).toBe(false);
  });

  it('rejects zero images', () => {
    expect(externalServiceSchema.safeParse({ ...base, images: [] }).success).toBe(false);
  });

  it('rejects more than 3 images', () => {
    const imgs = Array.from({ length: 4 }, (_, i) => ({ ...basePhoto, sortOrder: i }));
    expect(externalServiceSchema.safeParse({ ...base, images: imgs }).success).toBe(false);
  });
});
```

Run: `SKIP_DB=1 npm test -- tests/unit/external-service-schema.test.ts` → FAIL.

- [ ] **Step 2: Write `src/features/admin/external-services/schema.ts`**

```ts
import { z } from 'zod';
import { SERVICE_CATEGORIES } from '@/features/listings/categories';
import { MAX_IMAGES } from '@/features/listings/constants';

const imageSchema = z.object({
  path: z.string().trim().min(1).max(500),
  sortOrder: z.number().int().min(0),
});

const contactSchema = z.object({
  name: z.string().trim().min(1, 'Requerido').max(120),
  phone: z.string().trim().max(40).optional().default(''),
  email: z.string().trim().max(200).optional().default(''),
  url: z.string().trim().max(500).optional().default(''),
}).superRefine((v, ctx) => {
  if (!v.phone && !v.email && !v.url) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Se necesita al menos teléfono, correo o web',
    });
  }
});

export const externalServiceSchema = z.object({
  title: z.string().trim().min(3, 'Mínimo 3 caracteres').max(120),
  description: z.string().trim().min(10, 'Mínimo 10 caracteres').max(4000),
  category: z.string().trim().min(1),
  images: z.array(imageSchema).min(1, 'Al menos una foto').max(MAX_IMAGES.service, `Máximo ${MAX_IMAGES.service} fotos`),
  contact: contactSchema,
}).superRefine((v, ctx) => {
  if (!(SERVICE_CATEGORIES as readonly string[]).includes(v.category)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['category'],
      message: 'Categoría inválida para un servicio',
    });
  }
});

export type ExternalServiceInput = z.infer<typeof externalServiceSchema>;
```

Run tests → PASS (6/6).

- [ ] **Step 3: Commit**

```bash
git add src/features/admin/external-services/schema.ts tests/unit/external-service-schema.test.ts
git commit -m "feat(admin): external-service schema with contact-channel invariant"
```

---

## Task 3: External service admin service

**Files:**
- Create: `src/features/admin/external-services/service.ts`
- Create: `src/features/admin/external-services/queries.ts`
- Test: `tests/integration/admin-external-services.test.ts`

- [ ] **Step 1: Failing integration test**

```ts
import { describe, it, expect, beforeEach } from 'vitest';
import { prisma } from '@/lib/db';
import {
  createExternalService,
  updateExternalService,
  deleteExternalService,
} from '@/features/admin/external-services/service';

async function makeAdmin() {
  return prisma.user.create({
    data: {
      email: `admin+${Math.random()}@a.a`,
      passwordHash: 'x',
      name: 'Admin',
      phone: '0',
      isAdmin: true,
      status: 'approved',
    },
  });
}

const base = {
  title: 'Fontanería El Pino',
  description: 'Fontanería local de confianza.',
  category: 'ELECTRICAL_PLUMBING',
  images: [{ path: 'uploads/2026/04/x.webp', sortOrder: 0 }],
  contact: { name: 'Juan Pérez', phone: '600111222', email: '', url: '' },
};

describe('admin external-service service', () => {
  beforeEach(async () => {
    await prisma.listingImage.deleteMany();
    await prisma.listing.deleteMany();
    await prisma.adminAction.deleteMany();
    await prisma.user.deleteMany();
  });

  it('createExternalService writes a listing with source=external, ownerId=null, and audits', async () => {
    const admin = await makeAdmin();
    const r = await createExternalService({ adminId: admin.id, input: base });
    expect(r.source).toBe('external');
    expect(r.kind).toBe('service');
    expect(r.ownerId).toBeNull();
    expect(r.externalContactJson).toMatchObject({ name: 'Juan Pérez', phone: '600111222' });

    const a = await prisma.adminAction.findFirstOrThrow();
    expect(a.action).toBe('created_external_service');
    expect(a.targetId).toBe(r.id);
  });

  it('updateExternalService replaces images and updates contact, audits with edited_listing', async () => {
    const admin = await makeAdmin();
    const created = await createExternalService({ adminId: admin.id, input: base });
    const updated = await updateExternalService({
      adminId: admin.id,
      listingId: created.id,
      input: {
        ...base,
        title: 'Fontanería Nueva',
        images: [
          { path: 'uploads/2026/04/a.webp', sortOrder: 0 },
          { path: 'uploads/2026/04/b.webp', sortOrder: 1 },
        ],
        contact: { name: 'Ana', phone: '601', email: 'ana@example.com', url: '' },
      },
    });
    expect(updated.title).toBe('Fontanería Nueva');
    const imgs = await prisma.listingImage.findMany({ where: { listingId: created.id }, orderBy: { sortOrder: 'asc' } });
    expect(imgs.length).toBe(2);

    const actions = await prisma.adminAction.findMany({ orderBy: { createdAt: 'asc' } });
    expect(actions.map((a) => a.action)).toEqual(['created_external_service', 'edited_listing']);
  });

  it('deleteExternalService refuses to delete member listings', async () => {
    const admin = await makeAdmin();
    const member = await prisma.user.create({
      data: { email: 'm@m.m', passwordHash: 'x', name: 'M', phone: '1', status: 'approved' },
    });
    const memberListing = await prisma.listing.create({
      data: {
        ownerId: member.id,
        kind: 'service',
        source: 'member',
        title: 'Member service',
        description: 'Member-owned service description.',
        category: 'CLEANING',
        priceCents: null,
        isFree: false,
        state: 'active',
      },
    });
    await expect(
      deleteExternalService({ adminId: admin.id, listingId: memberListing.id }),
    ).rejects.toThrow();
  });

  it('deleteExternalService deletes an external listing and audits', async () => {
    const admin = await makeAdmin();
    const created = await createExternalService({ adminId: admin.id, input: base });
    await deleteExternalService({ adminId: admin.id, listingId: created.id });
    expect(await prisma.listing.count()).toBe(0);
    const actions = await prisma.adminAction.findMany({ orderBy: { createdAt: 'asc' } });
    expect(actions.map((a) => a.action)).toEqual(['created_external_service', 'deleted_listing']);
  });
});
```

Run: `npm test -- tests/integration/admin-external-services.test.ts` → FAIL.

- [ ] **Step 2: Write `src/features/admin/external-services/service.ts`**

```ts
import { withAudit } from '@/lib/audit';
import { prisma } from '@/lib/db';
import type { Listing } from '@prisma/client';
import { externalServiceSchema, type ExternalServiceInput } from './schema';

type CreateArgs = { adminId: string; input: ExternalServiceInput };
type UpdateArgs = { adminId: string; listingId: string; input: ExternalServiceInput };
type DeleteArgs = { adminId: string; listingId: string };

export async function createExternalService({ adminId, input }: CreateArgs): Promise<Listing> {
  const parsed = externalServiceSchema.parse(input);
  return withAudit(
    { adminId, action: 'created_external_service', targetType: 'listing', targetId: null },
    async (tx) => {
      const result = await tx.listing.create({
        data: {
          ownerId: null,
          kind: 'service',
          source: 'external',
          title: parsed.title,
          description: parsed.description,
          category: parsed.category,
          priceCents: null,
          isFree: false,
          state: 'active',
          externalContactJson: {
            name: parsed.contact.name,
            phone: parsed.contact.phone || null,
            email: parsed.contact.email || null,
            url: parsed.contact.url || null,
          },
          images: {
            createMany: {
              data: parsed.images.map((img, i) => ({ path: img.path, sortOrder: i })),
            },
          },
        },
      });
      return {
        result,
        snapshot: {
          id: result.id,
          title: result.title,
          category: result.category,
          contact: result.externalContactJson,
        },
      };
    },
  );
}

async function assertExternal(listingId: string) {
  const listing = await prisma.listing.findUnique({
    where: { id: listingId },
    select: { id: true, source: true, title: true, category: true },
  });
  if (!listing) throw new Error('not_found');
  if (listing.source !== 'external') throw new Error('not_external');
  return listing;
}

export async function updateExternalService({ adminId, listingId, input }: UpdateArgs): Promise<Listing> {
  await assertExternal(listingId);
  const parsed = externalServiceSchema.parse(input);
  return withAudit(
    { adminId, action: 'edited_listing', targetType: 'listing', targetId: listingId },
    async (tx) => {
      const before = await tx.listing.findUniqueOrThrow({
        where: { id: listingId },
        select: { title: true, category: true, externalContactJson: true },
      });
      await tx.listingImage.deleteMany({ where: { listingId } });
      const result = await tx.listing.update({
        where: { id: listingId },
        data: {
          title: parsed.title,
          description: parsed.description,
          category: parsed.category,
          externalContactJson: {
            name: parsed.contact.name,
            phone: parsed.contact.phone || null,
            email: parsed.contact.email || null,
            url: parsed.contact.url || null,
          },
          images: {
            createMany: {
              data: parsed.images.map((img, i) => ({ path: img.path, sortOrder: i })),
            },
          },
        },
      });
      return {
        result,
        snapshot: {
          before: { title: before.title, category: before.category, contact: before.externalContactJson },
          after: { title: result.title, category: result.category, contact: result.externalContactJson },
        },
      };
    },
  );
}

export async function deleteExternalService({ adminId, listingId }: DeleteArgs): Promise<void> {
  await assertExternal(listingId);
  await withAudit(
    { adminId, action: 'deleted_listing', targetType: 'listing', targetId: listingId },
    async (tx) => {
      const before = await tx.listing.findUniqueOrThrow({
        where: { id: listingId },
        select: { title: true, category: true, externalContactJson: true },
      });
      await tx.listing.delete({ where: { id: listingId } });
      return { result: undefined, snapshot: { title: before.title, category: before.category, contact: before.externalContactJson } };
    },
  );
}
```

- [ ] **Step 3: Write `src/features/admin/external-services/queries.ts`**

```ts
import { prisma } from '@/lib/db';

export async function listExternalServices() {
  return prisma.listing.findMany({
    where: { source: 'external' },
    orderBy: [{ state: 'asc' }, { createdAt: 'desc' }],
    include: { images: { orderBy: { sortOrder: 'asc' } } },
  });
}

export async function getExternalServiceById(id: string) {
  return prisma.listing.findUnique({
    where: { id },
    include: { images: { orderBy: { sortOrder: 'asc' } } },
  });
}
```

Run tests → PASS (4/4).

- [ ] **Step 4: Commit**

```bash
git add src/features/admin/external-services tests/integration/admin-external-services.test.ts
git commit -m "feat(admin): external-service CRUD with audit"
```

---

## Task 4: External service admin actions

**Files:**
- Create: `src/features/admin/external-services/actions.ts`

- [ ] **Step 1: Write the actions**

```ts
'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import {
  createExternalService,
  updateExternalService,
  deleteExternalService,
} from './service';
import { externalServiceSchema, type ExternalServiceInput } from './schema';
import { requireAdminId } from '@/features/admin/shared';

type Result =
  | { ok: true; id: string }
  | { ok: false; code: 'invalid' | 'forbidden' | 'error' };

export async function createExternalServiceAction(input: ExternalServiceInput): Promise<Result> {
  const adminId = await requireAdminId().catch(() => null);
  if (!adminId) return { ok: false, code: 'forbidden' };
  const parsed = externalServiceSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: 'invalid' };
  try {
    const listing = await createExternalService({ adminId, input: parsed.data });
    revalidatePath('/services');
    revalidatePath('/');
    revalidatePath('/admin');
    return { ok: true, id: listing.id };
  } catch {
    return { ok: false, code: 'error' };
  }
}

export async function updateExternalServiceAction(
  listingId: string,
  input: ExternalServiceInput,
): Promise<{ ok: true } | { ok: false; code: 'invalid' | 'forbidden' | 'error' }> {
  const adminId = await requireAdminId().catch(() => null);
  if (!adminId) return { ok: false, code: 'forbidden' };
  const parsed = externalServiceSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: 'invalid' };
  try {
    await updateExternalService({ adminId, listingId, input: parsed.data });
    revalidatePath(`/listing/${listingId}`);
    revalidatePath('/services');
    return { ok: true };
  } catch {
    return { ok: false, code: 'error' };
  }
}

export async function deleteExternalServiceAction(listingId: string) {
  const adminId = await requireAdminId();
  await deleteExternalService({ adminId, listingId });
  redirect('/admin/external-services');
}
```

- [ ] **Step 2: Commit**

```bash
git add src/features/admin/external-services/actions.ts
git commit -m "feat(admin): external-service server actions"
```

---

## Task 5: External service form (shared)

**Files:**
- Create: `src/app/admin/external-services/new/page.tsx`
- Create: `src/app/admin/external-services/new/NewExternalServiceForm.tsx`
- Create: `src/app/admin/external-services/[id]/edit/page.tsx`
- Create: `src/app/admin/external-services/page.tsx` (list)
- Modify: `src/messages/es.json` (admin.externalServices.*)

- [ ] **Step 1: Extend i18n** — add inside existing `admin` block in `es.json` (sibling of `dashboard`, `users`):

```json
"externalServices": {
  "title": "Servicios externos",
  "newCta": "Añadir servicio externo",
  "empty": "Todavía no hay servicios externos. Añade el primero.",
  "form": {
    "title": "Título",
    "titleHint": "Nombre comercial del servicio.",
    "description": "Descripción",
    "category": "Categoría",
    "categoryHint": "Elige la categoría que mejor encaje.",
    "contact": "Contacto",
    "contactName": "Nombre de contacto",
    "phone": "Teléfono",
    "email": "Correo",
    "url": "Web (opcional)",
    "contactHint": "Es obligatorio indicar al menos teléfono, correo o web.",
    "photos": "Fotos",
    "submit": "Crear servicio",
    "save": "Guardar cambios",
    "delete": "Eliminar",
    "cancel": "Cancelar",
    "errors": {
      "invalid": "Revisa los datos.",
      "forbidden": "No tienes permiso para hacer esto.",
      "error": "Algo salió mal. Inténtalo otra vez."
    }
  }
}
```

- [ ] **Step 2: Write the shared client form** — `src/app/admin/external-services/new/NewExternalServiceForm.tsx`

```tsx
'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { PhotoUploader, type Photo } from '@/components/listings/PhotoUploader';
import { SERVICE_CATEGORIES } from '@/features/listings/categories';
import { MAX_IMAGES } from '@/features/listings/constants';
import {
  createExternalServiceAction,
  updateExternalServiceAction,
  deleteExternalServiceAction,
} from '@/features/admin/external-services/actions';

type Initial = {
  id?: string;
  title: string;
  description: string;
  category: string;
  images: Photo[];
  contact: { name: string; phone: string; email: string; url: string };
};

export function ExternalServiceForm({ initial, mode }: { initial: Initial; mode: 'create' | 'edit' }) {
  const t = useTranslations('admin.externalServices.form');
  const tCat = useTranslations('categories.service');
  const router = useRouter();

  const [title, setTitle] = useState(initial.title);
  const [description, setDescription] = useState(initial.description);
  const [category, setCategory] = useState(initial.category);
  const [images, setImages] = useState<Photo[]>(initial.images);
  const [name, setName] = useState(initial.contact.name);
  const [phone, setPhone] = useState(initial.contact.phone);
  const [email, setEmail] = useState(initial.contact.email);
  const [url, setUrl] = useState(initial.contact.url);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  function submit() {
    setBanner(null);
    setSaving(true);
    startTransition(async () => {
      const payload = {
        title, description, category, images,
        contact: { name, phone, email, url },
      };
      if (mode === 'create') {
        const r = await createExternalServiceAction(payload);
        setSaving(false);
        if (r.ok) router.push('/admin/external-services');
        else setBanner(t(`errors.${r.code}`));
      } else if (initial.id) {
        const r = await updateExternalServiceAction(initial.id, payload);
        setSaving(false);
        if (r.ok) router.push('/admin/external-services');
        else setBanner(t(`errors.${r.code}`));
      }
    });
  }

  return (
    <div className="flex flex-col gap-5">
      {banner && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{banner}</p>}

      <Field id="title" label={t('title')} hint={t('titleHint')}>
        <Input id="title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} required />
      </Field>
      <Field id="description" label={t('description')}>
        <textarea
          id="description"
          value={description}
          maxLength={4000}
          rows={6}
          onChange={(e) => setDescription(e.target.value)}
          className="w-full rounded-lg border border-text-muted/30 bg-surface px-4 py-3 text-base"
        />
      </Field>
      <Field id="category" label={t('category')} hint={t('categoryHint')}>
        <div className="grid grid-cols-2 gap-2">
          {SERVICE_CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCategory(c)}
              className={`rounded-lg border px-4 py-3 text-left ${
                category === c ? 'border-primary bg-mint-soft' : 'border-text-muted/30 bg-surface'
              }`}
            >
              {tCat(c)}
            </button>
          ))}
        </div>
      </Field>

      <section className="rounded-2xl bg-surface p-4 shadow-sm">
        <h2 className="text-lg font-semibold mb-3">{t('contact')}</h2>
        <p className="mb-3 text-sm text-text-muted">{t('contactHint')}</p>
        <div className="flex flex-col gap-3">
          <Field id="name" label={t('contactName')}>
            <Input id="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} required />
          </Field>
          <Field id="phone" label={t('phone')}>
            <Input id="phone" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={40} />
          </Field>
          <Field id="email" label={t('email')}>
            <Input id="email" value={email} onChange={(e) => setEmail(e.target.value)} type="email" maxLength={200} />
          </Field>
          <Field id="url" label={t('url')}>
            <Input id="url" value={url} onChange={(e) => setUrl(e.target.value)} type="url" maxLength={500} />
          </Field>
        </div>
      </section>

      <Field id="photos" label={t('photos')}>
        <PhotoUploader photos={images} maxImages={MAX_IMAGES.service} onChange={setImages} />
      </Field>

      <div className="flex justify-between gap-3">
        <Button variant="ghost" onClick={() => router.push('/admin/external-services')}>
          {t('cancel')}
        </Button>
        <div className="flex gap-2">
          {mode === 'edit' && initial.id && (
            <form action={async () => { 'use server'; await deleteExternalServiceAction(initial.id!); }}>
              <Button variant="danger" type="submit">{t('delete')}</Button>
            </form>
          )}
          <Button onClick={submit} disabled={saving}>
            {mode === 'create' ? t('submit') : t('save')}
          </Button>
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 3: Write `new/page.tsx`**

```tsx
import { getTranslations } from 'next-intl/server';
import { ExternalServiceForm } from './NewExternalServiceForm';

export const dynamic = 'force-dynamic';

export default async function NewExternalServicePage() {
  const t = await getTranslations('admin.externalServices');
  return (
    <main>
      <h1 className="mb-6 text-2xl font-bold">{t('newCta')}</h1>
      <ExternalServiceForm
        mode="create"
        initial={{
          title: '', description: '', category: 'OTHER', images: [],
          contact: { name: '', phone: '', email: '', url: '' },
        }}
      />
    </main>
  );
}
```

- [ ] **Step 4: Write `[id]/edit/page.tsx`**

```tsx
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { getExternalServiceById } from '@/features/admin/external-services/queries';
import { ExternalServiceForm } from '../../new/NewExternalServiceForm';

export const dynamic = 'force-dynamic';

export default async function EditExternalServicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const listing = await getExternalServiceById(id);
  if (!listing || listing.source !== 'external') notFound();
  const t = await getTranslations('admin.externalServices');

  const contact = (listing.externalContactJson ?? {}) as Record<string, string | null | undefined>;

  return (
    <main>
      <h1 className="mb-6 text-2xl font-bold">{t('title')}</h1>
      <ExternalServiceForm
        mode="edit"
        initial={{
          id: listing.id,
          title: listing.title,
          description: listing.description,
          category: listing.category,
          images: listing.images.map((i) => ({ path: i.path, sortOrder: i.sortOrder })),
          contact: {
            name: String(contact.name ?? ''),
            phone: String(contact.phone ?? ''),
            email: String(contact.email ?? ''),
            url: String(contact.url ?? ''),
          },
        }}
      />
    </main>
  );
}
```

- [ ] **Step 5: Write `admin/external-services/page.tsx` (list)**

```tsx
import Link from 'next/link';
import Image from 'next/image';
import { getTranslations } from 'next-intl/server';
import { listExternalServices } from '@/features/admin/external-services/queries';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/listings/EmptyState';

export const dynamic = 'force-dynamic';

export default async function AdminExternalServicesPage() {
  const rows = await listExternalServices();
  const t = await getTranslations('admin.externalServices');
  const tCat = await getTranslations('categories.service');

  return (
    <main>
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-bold">{t('title')}</h1>
        <Link href="/admin/external-services/new" className="inline-flex">
          <Button>{t('newCta')}</Button>
        </Link>
      </div>

      {rows.length === 0 ? (
        <EmptyState title={t('empty')} />
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((l) => {
            const cover = l.images[0];
            return (
              <li key={l.id} className="rounded-2xl bg-surface p-3 shadow-sm flex gap-3 items-center">
                <div className="relative w-16 h-16 rounded-lg overflow-hidden bg-mint-soft flex-shrink-0">
                  {cover && <Image src={`/${cover.path}`} alt={l.title} fill sizes="64px" className="object-cover" />}
                </div>
                <div className="flex-1 min-w-0">
                  <Link href={`/admin/external-services/${l.id}/edit`} className="font-semibold hover:text-primary block truncate">
                    {l.title}
                  </Link>
                  <p className="text-xs text-text-muted">{tCat(l.category)}</p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
```

- [ ] **Step 6: Build verify** — `npm run build` succeeds.

- [ ] **Step 7: Commit**

```bash
git add src/app/admin/external-services src/messages/es.json
git commit -m "feat(admin): external-service list + create/edit form"
```

---

## Task 6: Listing detail shows external contact

**Files:**
- Modify: `src/app/listing/[id]/page.tsx`

- [ ] **Step 1:** Change the contact sidebar to branch on `source`. External listings have no owner but a `externalContactJson`; member listings use `listing.owner`.

Find the `<aside>` block in the listing detail page. Replace its contents with:

```tsx
      <aside className="rounded-2xl bg-surface p-4 shadow-sm">
        <h2 className="text-sm uppercase tracking-wider text-text-muted mb-3">{t('contact')}</h2>
        {!isLoggedIn ? (
          <p className="text-sm text-text-muted">
            <Link href="/login" className="text-primary underline">
              {t('loginToSeeContact')}
            </Link>
          </p>
        ) : listing.source === 'external' ? (
          (() => {
            const c = (listing.externalContactJson ?? {}) as Record<string, string | null | undefined>;
            return (
              <>
                <p className="font-semibold">{c.name}</p>
                {c.phone && (
                  <p className="mt-1 text-sm">
                    <span className="text-text-muted">{t('phone')}: </span>
                    <a href={`tel:${c.phone}`} className="text-primary">{c.phone}</a>
                  </p>
                )}
                {c.email && (
                  <p className="mt-1 text-sm">
                    <span className="text-text-muted">{t('email')}: </span>
                    <a href={`mailto:${c.email}`} className="text-primary">{c.email}</a>
                  </p>
                )}
                {c.url && (
                  <p className="mt-1 text-sm">
                    <a href={c.url} target="_blank" rel="noopener noreferrer" className="text-primary underline">
                      {c.url}
                    </a>
                  </p>
                )}
                <p className="mt-3 text-xs text-text-muted">{t('contactHint')}</p>
              </>
            );
          })()
        ) : listing.owner ? (
          <>
            <p className="font-semibold">{listing.owner.name}</p>
            {listing.owner.phone && (
              <p className="mt-1 text-sm">
                <span className="text-text-muted">{t('phone')}: </span>
                <a href={`tel:${listing.owner.phone}`} className="text-primary">{listing.owner.phone}</a>
              </p>
            )}
            {listing.owner.email && (
              <p className="mt-1 text-sm">
                <span className="text-text-muted">{t('email')}: </span>
                <a href={`mailto:${listing.owner.email}`} className="text-primary">{listing.owner.email}</a>
              </p>
            )}
            {listing.owner.address && (
              <p className="mt-1 text-sm">
                <span className="text-text-muted">{t('address')}: </span>
                {listing.owner.address}
              </p>
            )}
            <p className="mt-3 text-xs text-text-muted">{t('contactHint')}</p>
          </>
        ) : null}
      </aside>
```

- [ ] **Step 2: Build verify** — `npm run build` succeeds.

- [ ] **Step 3: Commit**

```bash
git add src/app/listing/[id]/page.tsx
git commit -m "feat(listings): show external contact on the detail page when source=external"
```

---

## Task 7: Suggestion public schema + service + action + page

**Files:**
- Create: `src/features/suggestions/schema.ts`
- Create: `src/features/suggestions/service.ts`
- Create: `src/features/suggestions/actions.ts`
- Create: `src/app/suggest-provider/page.tsx`
- Create: `src/app/suggest-provider/SuggestProviderForm.tsx`
- Test: `tests/unit/suggestions-schema.test.ts`
- Modify: `src/messages/es.json` (suggestions.*)

- [ ] **Step 1: Failing schema test** — `tests/unit/suggestions-schema.test.ts`

```ts
import { describe, it, expect } from 'vitest';
import { suggestionSchema } from '@/features/suggestions/schema';

describe('suggestionSchema', () => {
  it('accepts a valid suggestion', () => {
    const r = suggestionSchema.safeParse({
      name: 'Fontanero Paco',
      category: 'ELECTRICAL_PLUMBING',
      contact: '600111222',
      notes: 'Trabaja en la zona desde hace años.',
    });
    expect(r.success).toBe(true);
  });
  it('rejects missing name', () => {
    const r = suggestionSchema.safeParse({ name: '', category: 'CLEANING', contact: 'x', notes: 'y'.repeat(20) });
    expect(r.success).toBe(false);
  });
  it('rejects a product category', () => {
    const r = suggestionSchema.safeParse({ name: 'x', category: 'FURNITURE', contact: 'x', notes: 'y'.repeat(20) });
    expect(r.success).toBe(false);
  });
});
```

Run: `SKIP_DB=1 npm test -- tests/unit/suggestions-schema.test.ts` → FAIL.

- [ ] **Step 2: `src/features/suggestions/schema.ts`**

```ts
import { z } from 'zod';
import { SERVICE_CATEGORIES } from '@/features/listings/categories';

export const suggestionSchema = z.object({
  name: z.string().trim().min(1, 'Requerido').max(120),
  category: z.string().trim().min(1),
  contact: z.string().trim().min(1, 'Requerido').max(400),
  notes: z.string().trim().max(2000).optional().default(''),
}).superRefine((v, ctx) => {
  if (!(SERVICE_CATEGORIES as readonly string[]).includes(v.category)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['category'],
      message: 'Categoría inválida para un servicio',
    });
  }
});

export type SuggestionInput = z.infer<typeof suggestionSchema>;
```

Run tests → PASS.

- [ ] **Step 3: `src/features/suggestions/service.ts`**

```ts
import { prisma } from '@/lib/db';
import { suggestionSchema, type SuggestionInput } from './schema';

export async function createSuggestion(args: { suggestedById: string; input: SuggestionInput }) {
  const parsed = suggestionSchema.parse(args.input);
  return prisma.providerSuggestion.create({
    data: {
      suggestedById: args.suggestedById,
      name: parsed.name,
      category: parsed.category,
      contact: parsed.contact,
      notes: parsed.notes ?? '',
      status: 'pending',
    },
  });
}
```

- [ ] **Step 4: `src/features/suggestions/actions.ts`**

```ts
'use server';

import { headers } from 'next/headers';
import { auth } from '@/lib/auth';
import { limiters } from '@/lib/rate-limit';
import { createSuggestion } from './service';
import { suggestionSchema, type SuggestionInput } from './schema';

export async function createSuggestionAction(
  input: SuggestionInput,
): Promise<{ ok: true } | { ok: false; code: 'invalid' | 'rate_limited' | 'forbidden' | 'error' }> {
  const session = await auth();
  if (!session?.user?.id) return { ok: false, code: 'forbidden' };

  const h = await headers();
  const ip = h.get('x-forwarded-for')?.split(',')[0]?.trim() || h.get('x-real-ip') || 'unknown';
  const gate = limiters.suggestion.check(`suggestion:${session.user.id}:${ip}`);
  if (!gate.allowed) return { ok: false, code: 'rate_limited' };

  const parsed = suggestionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: 'invalid' };

  try {
    await createSuggestion({ suggestedById: session.user.id, input: parsed.data });
    return { ok: true };
  } catch {
    return { ok: false, code: 'error' };
  }
}
```

- [ ] **Step 5: i18n** — add inside `es.json` at the top level (sibling of `categories`, `listings`, etc.):

```json
"suggestions": {
  "title": "Sugerir un profesional",
  "subtitle": "¿Conoces a alguien que hace bien su trabajo? Compártelo con los vecinos.",
  "form": {
    "name": "Nombre del profesional o empresa",
    "category": "Categoría",
    "contact": "Cómo contactar",
    "contactHint": "Teléfono, correo o página web. Puedes poner varios.",
    "notes": "Notas (opcional)",
    "notesHint": "Cuéntanos qué hace y por qué lo recomiendas.",
    "submit": "Enviar sugerencia"
  },
  "success": "¡Gracias! Los administradores revisarán tu sugerencia.",
  "errors": {
    "invalid": "Revisa los datos.",
    "rateLimited": "Has enviado muchas sugerencias seguidas. Espera un rato.",
    "forbidden": "Necesitas una cuenta aprobada para sugerir profesionales.",
    "error": "Algo salió mal. Inténtalo otra vez."
  }
}
```

- [ ] **Step 6: `src/app/suggest-provider/SuggestProviderForm.tsx`**

```tsx
'use client';

import { useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { SERVICE_CATEGORIES } from '@/features/listings/categories';
import { createSuggestionAction } from '@/features/suggestions/actions';

export function SuggestProviderForm() {
  const t = useTranslations('suggestions');
  const tForm = useTranslations('suggestions.form');
  const tCat = useTranslations('categories.service');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('OTHER');
  const [contact, setContact] = useState('');
  const [notes, setNotes] = useState('');
  const [done, setDone] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  if (done) {
    return <p className="rounded-lg bg-mint-soft p-4 text-primary">{t('success')}</p>;
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        setBanner(null);
        startTransition(async () => {
          const r = await createSuggestionAction({ name, category, contact, notes });
          if (r.ok) setDone(true);
          else setBanner(t(`errors.${r.code}`));
        });
      }}
    >
      {banner && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{banner}</p>}
      <Field id="name" label={tForm('name')}>
        <Input id="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} required />
      </Field>
      <Field id="category" label={tForm('category')}>
        <div className="grid grid-cols-2 gap-2">
          {SERVICE_CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCategory(c)}
              className={`rounded-lg border px-4 py-3 text-left ${
                category === c ? 'border-primary bg-mint-soft' : 'border-text-muted/30 bg-surface'
              }`}
            >
              {tCat(c)}
            </button>
          ))}
        </div>
      </Field>
      <Field id="contact" label={tForm('contact')} hint={tForm('contactHint')}>
        <Input id="contact" value={contact} onChange={(e) => setContact(e.target.value)} maxLength={400} required />
      </Field>
      <Field id="notes" label={tForm('notes')} hint={tForm('notesHint')}>
        <textarea
          id="notes"
          value={notes}
          maxLength={2000}
          rows={4}
          onChange={(e) => setNotes(e.target.value)}
          className="w-full rounded-lg border border-text-muted/30 bg-surface px-4 py-3 text-base"
        />
      </Field>
      <Button type="submit" className="self-start">{tForm('submit')}</Button>
    </form>
  );
}
```

- [ ] **Step 7: `src/app/suggest-provider/page.tsx`**

```tsx
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { auth } from '@/lib/auth';
import { SuggestProviderForm } from './SuggestProviderForm';

export const dynamic = 'force-dynamic';

export default async function SuggestProviderPage() {
  const session = await auth().catch(() => null);
  if (!session?.user?.id) redirect('/login?next=/suggest-provider');
  const t = await getTranslations('suggestions');
  return (
    <main className="mx-auto max-w-xl px-4 py-8">
      <h1 className="text-2xl font-bold">{t('title')}</h1>
      <p className="mt-1 mb-6 text-sm text-text-muted">{t('subtitle')}</p>
      <SuggestProviderForm />
    </main>
  );
}
```

- [ ] **Step 8: Build verify** — `npm run build` succeeds.

- [ ] **Step 9: Commit**

```bash
git add src/features/suggestions src/app/suggest-provider src/messages/es.json tests/unit/suggestions-schema.test.ts
git commit -m "feat(suggestions): public provider-suggestion form and action"
```

---

## Task 8: Admin suggestions queue (queries + service + actions + pages)

**Files:**
- Create: `src/features/admin/suggestions/queries.ts`, `service.ts`, `actions.ts`
- Create: `src/app/admin/suggestions/page.tsx`, `[id]/page.tsx`
- Test: `tests/integration/admin-suggestions.test.ts`
- Modify: `src/messages/es.json` (admin.suggestions.*)

- [ ] **Step 1: Failing integration test** — `tests/integration/admin-suggestions.test.ts`

```ts
import { describe, it, expect, beforeEach } from 'vitest';
import { prisma } from '@/lib/db';
import {
  acceptSuggestion,
  rejectSuggestion,
} from '@/features/admin/suggestions/service';

async function makeAdmin() {
  return prisma.user.create({
    data: { email: `a+${Math.random()}@a.a`, passwordHash: 'x', name: 'A', phone: '1', isAdmin: true, status: 'approved' },
  });
}
async function makeUser() {
  return prisma.user.create({
    data: { email: `u+${Math.random()}@u.u`, passwordHash: 'x', name: 'U', phone: '1', status: 'approved' },
  });
}
async function makeSuggestion(suggestedById: string) {
  return prisma.providerSuggestion.create({
    data: {
      suggestedById,
      name: 'Fontanero Paco',
      category: 'ELECTRICAL_PLUMBING',
      contact: '600111222',
      notes: 'Notas',
      status: 'pending',
    },
  });
}

describe('admin suggestions service', () => {
  beforeEach(async () => {
    await prisma.providerSuggestion.deleteMany();
    await prisma.listingImage.deleteMany();
    await prisma.listing.deleteMany();
    await prisma.adminAction.deleteMany();
    await prisma.user.deleteMany();
  });

  it('acceptSuggestion marks it accepted and audits', async () => {
    const admin = await makeAdmin();
    const u = await makeUser();
    const s = await makeSuggestion(u.id);
    await acceptSuggestion({ adminId: admin.id, suggestionId: s.id });
    expect((await prisma.providerSuggestion.findUniqueOrThrow({ where: { id: s.id } })).status).toBe('accepted');
    const a = await prisma.adminAction.findFirstOrThrow();
    expect(a.action).toBe('accepted_suggestion');
    expect(a.targetId).toBe(s.id);
  });

  it('rejectSuggestion marks it rejected with an optional note', async () => {
    const admin = await makeAdmin();
    const u = await makeUser();
    const s = await makeSuggestion(u.id);
    await rejectSuggestion({ adminId: admin.id, suggestionId: s.id, note: 'no data' });
    const reread = await prisma.providerSuggestion.findUniqueOrThrow({ where: { id: s.id } });
    expect(reread.status).toBe('rejected');
    const a = await prisma.adminAction.findFirstOrThrow();
    expect(a.action).toBe('rejected_suggestion');
    expect(a.notes).toBe('no data');
  });
});
```

Run → FAIL.

- [ ] **Step 2: `src/features/admin/suggestions/service.ts`**

```ts
import { withAudit } from '@/lib/audit';
import type { ProviderSuggestion } from '@prisma/client';

type AcceptArgs = { adminId: string; suggestionId: string };
type RejectArgs = AcceptArgs & { note?: string };

export async function acceptSuggestion({ adminId, suggestionId }: AcceptArgs): Promise<ProviderSuggestion> {
  return withAudit(
    { adminId, action: 'accepted_suggestion', targetType: 'suggestion', targetId: suggestionId },
    async (tx) => {
      const before = await tx.providerSuggestion.findUniqueOrThrow({ where: { id: suggestionId } });
      const result = await tx.providerSuggestion.update({
        where: { id: suggestionId },
        data: { status: 'accepted', reviewedAt: new Date(), reviewedById: adminId },
      });
      return { result, snapshot: { name: before.name, category: before.category, contact: before.contact } };
    },
  );
}

export async function rejectSuggestion({ adminId, suggestionId, note }: RejectArgs): Promise<ProviderSuggestion> {
  return withAudit(
    { adminId, action: 'rejected_suggestion', targetType: 'suggestion', targetId: suggestionId, notes: note ?? null },
    async (tx) => {
      const before = await tx.providerSuggestion.findUniqueOrThrow({ where: { id: suggestionId } });
      const result = await tx.providerSuggestion.update({
        where: { id: suggestionId },
        data: { status: 'rejected', reviewedAt: new Date(), reviewedById: adminId },
      });
      return { result, snapshot: { name: before.name, category: before.category } };
    },
  );
}
```

- [ ] **Step 3: `src/features/admin/suggestions/queries.ts`**

```ts
import { prisma } from '@/lib/db';

export async function listSuggestions() {
  return prisma.providerSuggestion.findMany({
    orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
    include: { suggestedBy: { select: { id: true, name: true, email: true } } },
  });
}

export async function getSuggestionById(id: string) {
  return prisma.providerSuggestion.findUnique({
    where: { id },
    include: { suggestedBy: { select: { id: true, name: true, email: true } } },
  });
}
```

Run tests → PASS (2/2).

- [ ] **Step 4: `src/features/admin/suggestions/actions.ts`**

```ts
'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { acceptSuggestion, rejectSuggestion } from './service';
import { requireAdminId } from '@/features/admin/shared';

export async function acceptSuggestionAction(suggestionId: string) {
  const adminId = await requireAdminId();
  await acceptSuggestion({ adminId, suggestionId });
  revalidatePath('/admin/suggestions');
  redirect('/admin/external-services/new');
}

export async function rejectSuggestionAction(suggestionId: string, note?: string) {
  const adminId = await requireAdminId();
  await rejectSuggestion({ adminId, suggestionId, note });
  revalidatePath('/admin/suggestions');
  revalidatePath(`/admin/suggestions/${suggestionId}`);
}
```

- [ ] **Step 5: i18n** — in `es.json` inside `admin`:

```json
"suggestions": {
  "title": "Sugerencias de profesionales",
  "empty": "No hay sugerencias pendientes.",
  "status": {
    "pending": "Pendiente",
    "accepted": "Aceptada",
    "rejected": "Rechazada"
  },
  "actions": {
    "accept": "Aceptar y crear servicio",
    "reject": "Rechazar",
    "rejectNote": "Motivo (opcional)"
  }
}
```

- [ ] **Step 6: `src/app/admin/suggestions/page.tsx`**

```tsx
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { listSuggestions } from '@/features/admin/suggestions/queries';
import { EmptyState } from '@/components/listings/EmptyState';

export const dynamic = 'force-dynamic';

export default async function AdminSuggestionsPage() {
  const rows = await listSuggestions();
  const t = await getTranslations('admin.suggestions');
  const tCat = await getTranslations('categories.service');

  return (
    <main>
      <h1 className="mb-6 text-2xl font-bold">{t('title')}</h1>
      {rows.length === 0 ? (
        <EmptyState title={t('empty')} />
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((s) => (
            <li key={s.id} className="rounded-2xl bg-surface p-3 shadow-sm">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <Link href={`/admin/suggestions/${s.id}`} className="font-semibold hover:text-primary block truncate">
                    {s.name}
                  </Link>
                  <p className="text-xs text-text-muted">
                    {tCat(s.category)} · {s.suggestedBy.name}
                  </p>
                </div>
                <span className={`rounded-full px-2 py-0.5 text-xs ${s.status === 'pending' ? 'bg-yellow-100 text-yellow-900' : 'bg-mint-soft text-primary'}`}>
                  {t(`status.${s.status}`)}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
```

- [ ] **Step 7: `src/app/admin/suggestions/[id]/page.tsx`**

```tsx
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { getSuggestionById } from '@/features/admin/suggestions/queries';
import { Button } from '@/components/ui/Button';
import {
  acceptSuggestionAction,
  rejectSuggestionAction,
} from '@/features/admin/suggestions/actions';

export const dynamic = 'force-dynamic';

export default async function AdminSuggestionDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await getSuggestionById(id);
  if (!s) notFound();
  const t = await getTranslations('admin.suggestions');
  const tCat = await getTranslations('categories.service');

  return (
    <main>
      <h1 className="mb-4 text-2xl font-bold">{s.name}</h1>
      <dl className="text-sm space-y-1">
        <div><dt className="inline text-text-muted">Categoría: </dt><dd className="inline font-medium">{tCat(s.category)}</dd></div>
        <div><dt className="inline text-text-muted">Contacto: </dt><dd className="inline font-medium">{s.contact}</dd></div>
        <div><dt className="inline text-text-muted">Sugerido por: </dt><dd className="inline font-medium">{s.suggestedBy.name}</dd></div>
        <div><dt className="inline text-text-muted">Estado: </dt><dd className="inline font-medium">{t(`status.${s.status}`)}</dd></div>
      </dl>
      {s.notes && <p className="mt-4 whitespace-pre-wrap text-text">{s.notes}</p>}

      {s.status === 'pending' && (
        <div className="mt-6 flex gap-3">
          <form action={async () => { 'use server'; await acceptSuggestionAction(s.id); }}>
            <Button>{t('actions.accept')}</Button>
          </form>
          <form action={async (fd) => {
            'use server';
            const note = String(fd.get('note') ?? '') || undefined;
            await rejectSuggestionAction(s.id, note);
          }}>
            <input name="note" placeholder={t('actions.rejectNote')} className="rounded-lg border border-text-muted/30 bg-surface px-3 py-2 text-sm" />
            <Button variant="secondary" type="submit">{t('actions.reject')}</Button>
          </form>
        </div>
      )}
    </main>
  );
}
```

- [ ] **Step 8: Build verify** — `npm run build` succeeds.

- [ ] **Step 9: Commit**

```bash
git add src/features/admin/suggestions src/app/admin/suggestions tests/integration/admin-suggestions.test.ts src/messages/es.json
git commit -m "feat(admin): suggestion queue + accept/reject actions with audit"
```

---

## Task 9: Report public schema + service + action

**Files:**
- Create: `src/features/reports/schema.ts`
- Create: `src/features/reports/service.ts`
- Create: `src/features/reports/actions.ts`
- Test: `tests/unit/reports-schema.test.ts`
- Modify: `src/messages/es.json` (reports.*)

- [ ] **Step 1: Failing test** — `tests/unit/reports-schema.test.ts`

```ts
import { describe, it, expect } from 'vitest';
import { reportSchema } from '@/features/reports/schema';

describe('reportSchema', () => {
  it('accepts a valid report', () => {
    expect(
      reportSchema.safeParse({
        listingId: 'some-id',
        reason: 'spam',
        notes: 'Detalles',
      }).success,
    ).toBe(true);
  });

  it('rejects an empty reason', () => {
    expect(
      reportSchema.safeParse({ listingId: 'some-id', reason: '', notes: '' }).success,
    ).toBe(false);
  });
});
```

Run → FAIL.

- [ ] **Step 2: `src/features/reports/schema.ts`**

```ts
import { z } from 'zod';

export const reportSchema = z.object({
  listingId: z.string().trim().min(1),
  reason: z.string().trim().min(1, 'Requerido').max(80),
  notes: z.string().trim().max(2000).optional().default(''),
});

export type ReportInput = z.infer<typeof reportSchema>;
```

Run tests → PASS.

- [ ] **Step 3: `src/features/reports/service.ts`**

```ts
import { prisma } from '@/lib/db';
import type { ReportInput } from './schema';

export async function createReport(args: { reporterId: string | null; input: ReportInput }) {
  return prisma.report.create({
    data: {
      listingId: args.input.listingId,
      reporterId: args.reporterId,
      reason: args.input.reason,
      notes: args.input.notes ?? null,
    },
  });
}
```

- [ ] **Step 4: `src/features/reports/actions.ts`**

```ts
'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { limiters } from '@/lib/rate-limit';
import { reportSchema, type ReportInput } from './schema';
import { createReport } from './service';

export async function createReportAction(
  input: ReportInput,
): Promise<{ ok: true } | { ok: false; code: 'invalid' | 'forbidden' | 'rate_limited' | 'error' }> {
  const session = await auth();
  if (!session?.user?.id) return { ok: false, code: 'forbidden' };

  const h = await headers();
  const ip = h.get('x-forwarded-for')?.split(',')[0]?.trim() || h.get('x-real-ip') || 'unknown';
  const gate = limiters.suggestion.check(`report:${session.user.id}:${ip}`);
  if (!gate.allowed) return { ok: false, code: 'rate_limited' };

  const parsed = reportSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: 'invalid' };
  try {
    await createReport({ reporterId: session.user.id, input: parsed.data });
    return { ok: true };
  } catch {
    return { ok: false, code: 'error' };
  }
}
```

- [ ] **Step 5: i18n** — add top-level `reports` in `es.json`:

```json
"reports": {
  "title": "Reportar publicación",
  "intro": "Cuéntanos qué pasa con esta publicación.",
  "reason": "Motivo",
  "reasonHint": "Por ejemplo: spam, información incorrecta, contenido inapropiado.",
  "notes": "Detalles (opcional)",
  "submit": "Enviar reporte",
  "success": "Gracias. Los administradores revisarán el reporte.",
  "linkLabel": "Reportar publicación",
  "errors": {
    "invalid": "Revisa los datos.",
    "forbidden": "Necesitas una cuenta aprobada para reportar.",
    "rateLimited": "Has enviado muchos reportes seguidos. Espera un rato.",
    "error": "Algo salió mal. Inténtalo otra vez."
  }
}
```

- [ ] **Step 6: Commit**

```bash
git add src/features/reports src/messages/es.json tests/unit/reports-schema.test.ts
git commit -m "feat(reports): public report schema, service, action"
```

---

## Task 10: Report form page + link on listing detail

**Files:**
- Create: `src/app/listing/[id]/report/page.tsx`
- Create: `src/app/listing/[id]/report/ReportForm.tsx`
- Modify: `src/app/listing/[id]/page.tsx` — add Reportar link (for logged-in users)

- [ ] **Step 1: Write `ReportForm.tsx`**

```tsx
'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { createReportAction } from '@/features/reports/actions';

export function ReportForm({ listingId }: { listingId: string }) {
  const t = useTranslations('reports');
  const router = useRouter();
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [done, setDone] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  if (done) {
    return (
      <div className="flex flex-col gap-4">
        <p className="rounded-lg bg-mint-soft p-4 text-primary">{t('success')}</p>
        <Button onClick={() => router.push(`/listing/${listingId}`)}>Volver</Button>
      </div>
    );
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        setBanner(null);
        startTransition(async () => {
          const r = await createReportAction({ listingId, reason, notes });
          if (r.ok) setDone(true);
          else setBanner(t(`errors.${r.code}`));
        });
      }}
    >
      {banner && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{banner}</p>}
      <p className="text-sm text-text-muted">{t('intro')}</p>
      <Field id="reason" label={t('reason')} hint={t('reasonHint')}>
        <Input id="reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={80} required />
      </Field>
      <Field id="notes" label={t('notes')}>
        <textarea
          id="notes"
          value={notes}
          maxLength={2000}
          rows={4}
          onChange={(e) => setNotes(e.target.value)}
          className="w-full rounded-lg border border-text-muted/30 bg-surface px-4 py-3 text-base"
        />
      </Field>
      <Button type="submit" className="self-start">{t('submit')}</Button>
    </form>
  );
}
```

- [ ] **Step 2: `src/app/listing/[id]/report/page.tsx`**

```tsx
import { notFound, redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { auth } from '@/lib/auth';
import { getListingById } from '@/features/listings/queries';
import { ReportForm } from './ReportForm';

export const dynamic = 'force-dynamic';

export default async function ReportListingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await auth().catch(() => null);
  if (!session?.user?.id) redirect(`/login?next=/listing/${id}/report`);
  const listing = await getListingById(id);
  if (!listing || listing.state === 'hidden') notFound();
  const t = await getTranslations('reports');
  return (
    <main className="mx-auto max-w-xl px-4 py-8">
      <h1 className="mb-1 text-2xl font-bold">{t('title')}</h1>
      <p className="mb-6 text-sm text-text-muted">{listing.title}</p>
      <ReportForm listingId={listing.id} />
    </main>
  );
}
```

- [ ] **Step 3: Add the Reportar link** — in `src/app/listing/[id]/page.tsx`, below the description paragraph, add (only for logged-in users):

```tsx
        {isLoggedIn && (
          <p className="mt-4">
            <Link href={`/listing/${listing.id}/report`} className="text-sm text-text-muted hover:text-primary">
              {(await getTranslations('reports'))('linkLabel')}
            </Link>
          </p>
        )}
```

(If `Link` isn't already imported, add `import Link from 'next/link';`.)

Simpler alternative: move the `getTranslations('reports')` call to the top of the component:

```tsx
const tReports = await getTranslations('reports');
```

then use `{tReports('linkLabel')}` in the JSX.

- [ ] **Step 4: Build verify** — `npm run build` succeeds.

- [ ] **Step 5: Commit**

```bash
git add src/app/listing/[id]/report src/app/listing/[id]/page.tsx
git commit -m "feat(reports): report form + link from listing detail"
```

---

## Task 11: Admin reports queue (service + queries + actions + pages)

**Files:**
- Create: `src/features/admin/reports/{service,queries,actions}.ts`
- Create: `src/app/admin/reports/{page,[id]/page}.tsx`
- Test: `tests/integration/admin-reports.test.ts`
- Modify: `src/messages/es.json` (admin.reports.*)

- [ ] **Step 1: Failing test** — `tests/integration/admin-reports.test.ts`

```ts
import { describe, it, expect, beforeEach } from 'vitest';
import { prisma } from '@/lib/db';
import {
  hideListingByReport,
  banOwnerByReport,
  dismissReport,
} from '@/features/admin/reports/service';

async function setup() {
  const admin = await prisma.user.create({
    data: { email: `a+${Math.random()}@a.a`, passwordHash: 'x', name: 'A', phone: '1', isAdmin: true, status: 'approved' },
  });
  const owner = await prisma.user.create({
    data: { email: `o+${Math.random()}@o.o`, passwordHash: 'x', name: 'O', phone: '1', status: 'approved' },
  });
  const listing = await prisma.listing.create({
    data: {
      ownerId: owner.id,
      kind: 'product',
      source: 'member',
      title: 'T',
      description: 'Descripción de prueba.',
      category: 'TOOLS',
      priceCents: 100,
      isFree: false,
      state: 'active',
    },
  });
  const report = await prisma.report.create({
    data: { listingId: listing.id, reporterId: admin.id, reason: 'spam' },
  });
  return { admin, owner, listing, report };
}

describe('admin reports service', () => {
  beforeEach(async () => {
    await prisma.report.deleteMany();
    await prisma.listingImage.deleteMany();
    await prisma.listing.deleteMany();
    await prisma.adminAction.deleteMany();
    await prisma.user.deleteMany();
  });

  it('hideListingByReport hides the listing and marks the report resolved', async () => {
    const { admin, listing, report } = await setup();
    await hideListingByReport({ adminId: admin.id, reportId: report.id });
    expect((await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } })).state).toBe('hidden');
    const r = await prisma.report.findUniqueOrThrow({ where: { id: report.id } });
    expect(r.resolvedAt).not.toBeNull();
    expect((await prisma.adminAction.findFirstOrThrow()).action).toBe('hid_listing_via_report');
  });

  it('banOwnerByReport soft-deletes the owner and hides their listings', async () => {
    const { admin, owner, report } = await setup();
    await banOwnerByReport({ adminId: admin.id, reportId: report.id });
    const reread = await prisma.user.findUniqueOrThrow({ where: { id: owner.id } });
    expect(reread.status).toBe('deleted');
    const listings = await prisma.listing.findMany({ where: { ownerId: owner.id } });
    expect(listings.every((l) => l.state === 'hidden')).toBe(true);
    expect((await prisma.adminAction.findFirstOrThrow()).action).toBe('banned_user');
  });

  it('dismissReport marks report resolved without touching the listing', async () => {
    const { admin, listing, report } = await setup();
    await dismissReport({ adminId: admin.id, reportId: report.id });
    expect((await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } })).state).toBe('active');
    const r = await prisma.report.findUniqueOrThrow({ where: { id: report.id } });
    expect(r.resolvedAt).not.toBeNull();
    expect((await prisma.adminAction.findFirstOrThrow()).action).toBe('dismissed_report');
  });
});
```

Run → FAIL.

- [ ] **Step 2: `src/features/admin/reports/service.ts`**

```ts
import { withAudit } from '@/lib/audit';

type Args = { adminId: string; reportId: string };

export async function hideListingByReport({ adminId, reportId }: Args): Promise<void> {
  await withAudit(
    { adminId, action: 'hid_listing_via_report', targetType: 'report', targetId: reportId },
    async (tx) => {
      const report = await tx.report.findUniqueOrThrow({
        where: { id: reportId },
        include: { listing: { select: { id: true, title: true, ownerId: true } } },
      });
      await tx.listing.update({ where: { id: report.listingId }, data: { state: 'hidden' } });
      await tx.report.update({
        where: { id: reportId },
        data: { resolvedAt: new Date(), resolvedById: adminId },
      });
      return { result: undefined, snapshot: { listingId: report.listingId, listingTitle: report.listing.title, reason: report.reason } };
    },
  );
}

export async function banOwnerByReport({ adminId, reportId }: Args): Promise<void> {
  await withAudit(
    { adminId, action: 'banned_user', targetType: 'report', targetId: reportId },
    async (tx) => {
      const report = await tx.report.findUniqueOrThrow({
        where: { id: reportId },
        include: { listing: { select: { ownerId: true, title: true } } },
      });
      const ownerId = report.listing.ownerId;
      if (ownerId) {
        const anon = `deleted-${crypto.randomUUID()}@local`;
        const before = await tx.user.findUniqueOrThrow({ where: { id: ownerId } });
        await tx.user.update({
          where: { id: ownerId },
          data: { status: 'deleted', email: anon, isAdmin: false },
        });
        await tx.listing.updateMany({ where: { ownerId }, data: { state: 'hidden' } });
        await tx.report.update({ where: { id: reportId }, data: { resolvedAt: new Date(), resolvedById: adminId } });
        return { result: undefined, snapshot: { ownerEmail: before.email, ownerName: before.name, listingTitle: report.listing.title } };
      }
      // External listing (no owner) — treat like hide.
      await tx.listing.update({ where: { id: report.listingId }, data: { state: 'hidden' } });
      await tx.report.update({ where: { id: reportId }, data: { resolvedAt: new Date(), resolvedById: adminId } });
      return { result: undefined, snapshot: { listingTitle: report.listing.title, note: 'external listing — no owner to ban' } };
    },
  );
}

export async function dismissReport({ adminId, reportId }: Args): Promise<void> {
  await withAudit(
    { adminId, action: 'dismissed_report', targetType: 'report', targetId: reportId },
    async (tx) => {
      const report = await tx.report.findUniqueOrThrow({ where: { id: reportId } });
      await tx.report.update({ where: { id: reportId }, data: { resolvedAt: new Date(), resolvedById: adminId } });
      return { result: undefined, snapshot: { listingId: report.listingId, reason: report.reason } };
    },
  );
}
```

- [ ] **Step 3: `src/features/admin/reports/queries.ts`**

```ts
import { prisma } from '@/lib/db';

export async function listReports() {
  return prisma.report.findMany({
    orderBy: [{ resolvedAt: { sort: 'asc', nulls: 'first' } }, { createdAt: 'desc' }],
    include: {
      listing: { select: { id: true, title: true, state: true } },
      reporter: { select: { id: true, name: true } },
    },
  });
}

export async function getReportById(id: string) {
  return prisma.report.findUnique({
    where: { id },
    include: {
      listing: { select: { id: true, title: true, state: true, source: true, ownerId: true } },
      reporter: { select: { id: true, name: true, email: true } },
    },
  });
}
```

- [ ] **Step 4: `src/features/admin/reports/actions.ts`**

```ts
'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import {
  hideListingByReport,
  banOwnerByReport,
  dismissReport,
} from './service';
import { requireAdminId } from '@/features/admin/shared';

export async function hideListingByReportAction(reportId: string) {
  const adminId = await requireAdminId();
  await hideListingByReport({ adminId, reportId });
  revalidatePath('/admin/reports');
  redirect('/admin/reports');
}

export async function banOwnerByReportAction(reportId: string) {
  const adminId = await requireAdminId();
  await banOwnerByReport({ adminId, reportId });
  revalidatePath('/admin/reports');
  redirect('/admin/reports');
}

export async function dismissReportAction(reportId: string) {
  const adminId = await requireAdminId();
  await dismissReport({ adminId, reportId });
  revalidatePath('/admin/reports');
  redirect('/admin/reports');
}
```

- [ ] **Step 5: i18n** — under `admin` in `es.json`:

```json
"reports": {
  "title": "Reportes",
  "empty": "No hay reportes sin resolver.",
  "columns": {
    "listing": "Publicación",
    "reason": "Motivo",
    "reporter": "Reportado por",
    "status": "Estado"
  },
  "status": {
    "open": "Abierto",
    "resolved": "Resuelto"
  },
  "actions": {
    "hide": "Ocultar publicación",
    "ban": "Banear al vendedor",
    "dismiss": "Descartar"
  }
}
```

- [ ] **Step 6: `src/app/admin/reports/page.tsx`**

```tsx
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { listReports } from '@/features/admin/reports/queries';
import { EmptyState } from '@/components/listings/EmptyState';

export const dynamic = 'force-dynamic';

export default async function AdminReportsPage() {
  const rows = await listReports();
  const t = await getTranslations('admin.reports');

  return (
    <main>
      <h1 className="mb-6 text-2xl font-bold">{t('title')}</h1>
      {rows.length === 0 ? (
        <EmptyState title={t('empty')} />
      ) : (
        <table className="w-full border-collapse text-sm">
          <thead className="text-left text-text-muted">
            <tr>
              <th className="py-2">{t('columns.listing')}</th>
              <th>{t('columns.reason')}</th>
              <th>{t('columns.reporter')}</th>
              <th>{t('columns.status')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-text-muted/10">
                <td className="py-2">
                  <Link href={`/admin/reports/${r.id}`} className="font-medium hover:text-primary">
                    {r.listing.title}
                  </Link>
                </td>
                <td>{r.reason}</td>
                <td className="text-text-muted">{r.reporter?.name ?? '—'}</td>
                <td>
                  <span className={`rounded-full px-2 py-0.5 text-xs ${r.resolvedAt ? 'bg-mint-soft text-primary' : 'bg-yellow-100 text-yellow-900'}`}>
                    {t(`status.${r.resolvedAt ? 'resolved' : 'open'}`)}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}
```

- [ ] **Step 7: `src/app/admin/reports/[id]/page.tsx`**

```tsx
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { getReportById } from '@/features/admin/reports/queries';
import { Button } from '@/components/ui/Button';
import {
  hideListingByReportAction,
  banOwnerByReportAction,
  dismissReportAction,
} from '@/features/admin/reports/actions';

export const dynamic = 'force-dynamic';

export default async function AdminReportDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = await getReportById(id);
  if (!r) notFound();
  const t = await getTranslations('admin.reports');

  return (
    <main>
      <h1 className="mb-2 text-2xl font-bold">{r.listing.title}</h1>
      <p className="text-sm">
        <Link href={`/listing/${r.listing.id}`} className="text-primary underline">
          Ver publicación
        </Link>
      </p>
      <dl className="mt-4 text-sm space-y-1">
        <div><dt className="inline text-text-muted">Motivo: </dt><dd className="inline font-medium">{r.reason}</dd></div>
        {r.notes && <div><dt className="inline text-text-muted">Detalles: </dt><dd className="inline">{r.notes}</dd></div>}
        <div><dt className="inline text-text-muted">Reportado por: </dt><dd className="inline">{r.reporter?.name ?? '—'}</dd></div>
      </dl>
      {!r.resolvedAt && (
        <div className="mt-6 flex flex-wrap gap-3">
          <form action={async () => { 'use server'; await hideListingByReportAction(r.id); }}>
            <Button variant="secondary" type="submit">{t('actions.hide')}</Button>
          </form>
          {r.listing.ownerId && (
            <form action={async () => { 'use server'; await banOwnerByReportAction(r.id); }}>
              <Button variant="danger" type="submit">{t('actions.ban')}</Button>
            </form>
          )}
          <form action={async () => { 'use server'; await dismissReportAction(r.id); }}>
            <Button variant="ghost" type="submit">{t('actions.dismiss')}</Button>
          </form>
        </div>
      )}
    </main>
  );
}
```

- [ ] **Step 8: Build verify** — `npm run build` succeeds.

- [ ] **Step 9: Commit**

```bash
git add src/features/admin/reports src/app/admin/reports tests/integration/admin-reports.test.ts src/messages/es.json
git commit -m "feat(admin): reports queue + hide/ban/dismiss actions with audit"
```

---

## Task 12: Audit log queries + page

**Files:**
- Create: `src/features/admin/audit/queries.ts`
- Create: `src/app/admin/audit/page.tsx`
- Test: `tests/integration/admin-audit-queries.test.ts`
- Modify: `src/messages/es.json` (admin.audit.*)

- [ ] **Step 1: Failing test**

```ts
import { describe, it, expect, beforeEach } from 'vitest';
import { prisma } from '@/lib/db';
import { listAuditActions } from '@/features/admin/audit/queries';

describe('listAuditActions', () => {
  beforeEach(async () => {
    await prisma.adminAction.deleteMany();
    await prisma.user.deleteMany();
  });

  it('returns rows newest first with the admin name joined', async () => {
    const admin = await prisma.user.create({
      data: { email: 'a@a.a', passwordHash: 'x', name: 'Anna', phone: '1', isAdmin: true, status: 'approved' },
    });
    await prisma.adminAction.create({
      data: {
        adminId: admin.id,
        action: 'approved_user',
        targetType: 'user',
        targetId: null,
        snapshotJson: { email: 'u@u.u' },
      },
    });
    const rows = await listAuditActions({});
    expect(rows.length).toBe(1);
    expect(rows[0]!.admin.name).toBe('Anna');
  });

  it('filters by action type', async () => {
    const admin = await prisma.user.create({
      data: { email: 'a2@a.a', passwordHash: 'x', name: 'B', phone: '1', isAdmin: true, status: 'approved' },
    });
    await prisma.adminAction.create({
      data: { adminId: admin.id, action: 'approved_user', targetType: 'user', snapshotJson: {} },
    });
    await prisma.adminAction.create({
      data: { adminId: admin.id, action: 'deleted_user', targetType: 'user', snapshotJson: {} },
    });
    const approved = await listAuditActions({ action: 'approved_user' });
    expect(approved.length).toBe(1);
    expect(approved[0]!.action).toBe('approved_user');
  });
});
```

Run → FAIL.

- [ ] **Step 2: `src/features/admin/audit/queries.ts`**

```ts
import { prisma } from '@/lib/db';
import type { AdminActionType, AdminActionTarget } from '@prisma/client';

type Filters = {
  adminId?: string;
  action?: AdminActionType;
  targetType?: AdminActionTarget;
};

const PAGE_SIZE = 100;

export async function listAuditActions(filters: Filters) {
  return prisma.adminAction.findMany({
    where: {
      adminId: filters.adminId,
      action: filters.action,
      targetType: filters.targetType,
    },
    orderBy: { createdAt: 'desc' },
    include: { admin: { select: { id: true, name: true, email: true } } },
    take: PAGE_SIZE,
  });
}
```

Run tests → PASS (2/2).

- [ ] **Step 3: i18n** — under `admin`:

```json
"audit": {
  "title": "Auditoría",
  "empty": "No hay acciones registradas.",
  "columns": {
    "when": "Cuándo",
    "who": "Quién",
    "what": "Acción",
    "target": "Objetivo",
    "notes": "Notas"
  },
  "actions": {
    "approved_user": "Aprobó un usuario",
    "rejected_user": "Rechazó un usuario",
    "promoted_admin": "Dio privilegios de admin",
    "demoted_admin": "Quitó privilegios de admin",
    "deleted_user": "Eliminó un usuario",
    "edited_listing": "Editó una publicación",
    "deleted_listing": "Eliminó una publicación",
    "created_external_service": "Creó un servicio externo",
    "accepted_suggestion": "Aceptó una sugerencia",
    "rejected_suggestion": "Rechazó una sugerencia",
    "hid_listing_via_report": "Ocultó una publicación (reporte)",
    "banned_user": "Baneó a un usuario",
    "dismissed_report": "Descartó un reporte"
  }
}
```

- [ ] **Step 4: `src/app/admin/audit/page.tsx`**

```tsx
import { getTranslations } from 'next-intl/server';
import { listAuditActions } from '@/features/admin/audit/queries';
import { EmptyState } from '@/components/listings/EmptyState';

export const dynamic = 'force-dynamic';

export default async function AdminAuditPage() {
  const rows = await listAuditActions({});
  const t = await getTranslations('admin.audit');

  return (
    <main>
      <h1 className="mb-6 text-2xl font-bold">{t('title')}</h1>
      {rows.length === 0 ? (
        <EmptyState title={t('empty')} />
      ) : (
        <table className="w-full border-collapse text-sm">
          <thead className="text-left text-text-muted">
            <tr>
              <th className="py-2">{t('columns.when')}</th>
              <th>{t('columns.who')}</th>
              <th>{t('columns.what')}</th>
              <th>{t('columns.target')}</th>
              <th>{t('columns.notes')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((a) => (
              <tr key={a.id} className="border-t border-text-muted/10">
                <td className="py-2 text-text-muted">{a.createdAt.toLocaleString('es-ES')}</td>
                <td>{a.admin.name}</td>
                <td>{t(`actions.${a.action}`)}</td>
                <td className="text-text-muted">{a.targetType}{a.targetId ? `:${a.targetId.slice(0, 6)}…` : ''}</td>
                <td className="text-text-muted">{a.notes ?? ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}
```

- [ ] **Step 5: Build verify** — `npm run build` succeeds.

- [ ] **Step 6: Commit**

```bash
git add src/features/admin/audit src/app/admin/audit tests/integration/admin-audit-queries.test.ts src/messages/es.json
git commit -m "feat(admin): audit log queries and page"
```

---

## Task 13: Admin navigation + dashboard counts update

**Files:**
- Modify: `src/app/admin/layout.tsx` — add links for new sections
- Modify: `src/app/admin/page.tsx` — add counts for pending suggestions + open reports

- [ ] **Step 1: Extend the sidebar nav** in `layout.tsx`, inside the `<aside>`:

```tsx
        <Link href="/admin" className="hover:text-primary">Dashboard</Link>
        <Link href="/admin/users" className="hover:text-primary">{t('dashboard.users')}</Link>
        <Link href="/admin/external-services" className="hover:text-primary">{t('externalServices.title')}</Link>
        <Link href="/admin/suggestions" className="hover:text-primary">{t('suggestions.title')}</Link>
        <Link href="/admin/reports" className="hover:text-primary">{t('reports.title')}</Link>
        <Link href="/admin/audit" className="hover:text-primary">{t('audit.title')}</Link>
```

Keep the rest of the file unchanged.

- [ ] **Step 2: Extend the dashboard page** — `src/app/admin/page.tsx`. Replace the `Promise.all` block with:

```tsx
  const [pending, approved, total, externals, suggestions, openReports] = await Promise.all([
    prisma.user.count({ where: { status: 'pending' } }),
    prisma.user.count({ where: { status: 'approved' } }),
    prisma.user.count(),
    prisma.listing.count({ where: { source: 'external' } }),
    prisma.providerSuggestion.count({ where: { status: 'pending' } }),
    prisma.report.count({ where: { resolvedAt: null } }),
  ]);
```

And extend the `<dl>` grid with three more `<Stat>` entries (add to the existing three):

```tsx
        <Stat label="Servicios externos" value={externals} />
        <Stat label="Sugerencias pendientes" value={suggestions} emphasis={suggestions > 0} />
        <Stat label="Reportes abiertos" value={openReports} emphasis={openReports > 0} />
```

(Plain strings for now; can be moved to i18n in Plan 4 polish.)

- [ ] **Step 3: Build verify** — `npm run build` succeeds.

- [ ] **Step 4: Commit**

```bash
git add src/app/admin/layout.tsx src/app/admin/page.tsx
git commit -m "feat(admin): dashboard counts + sidebar links for new sections"
```

---

## Task 14: Link to /suggest-provider from somewhere

**Files:**
- Modify: `src/app/services/page.tsx` — add a subtle link above the grid for approved users

- [ ] **Step 1:** Near the top of `ServicesPage`, after fetching the `session`, add a small notice when the user is logged in:

Actually the services page currently doesn't fetch the session. Add it:

```tsx
import { auth } from '@/lib/auth';
import Link from 'next/link';
```

Inside the page component, right after the schema parse line, add:

```tsx
  const session = await auth().catch(() => null);
  const isLoggedIn = !!session?.user?.id;
```

And in the JSX, below the `<FilterBar />` and above the grid div, add:

```tsx
      {isLoggedIn && (
        <p className="mt-3 text-sm text-text-muted">
          ¿Conoces un buen profesional?{' '}
          <Link href="/suggest-provider" className="text-primary underline">
            Sugiérelo
          </Link>.
        </p>
      )}
```

- [ ] **Step 2: Build verify** — `npm run build` succeeds.

- [ ] **Step 3: Commit**

```bash
git add src/app/services/page.tsx
git commit -m "feat(services): link to /suggest-provider for logged-in users"
```

---

## Task 15: E2E smoke — report flow

**Files:**
- Create: `tests/e2e/report-flow.spec.ts`

- [ ] **Step 1: Write the spec**

```ts
import { test, expect } from '@playwright/test';
import { execSync } from 'node:child_process';
import { writeFileSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';

function runScript(script: string): string {
  const projectRoot = process.cwd();
  const tmp = join(projectRoot, `.e2e-${Date.now()}-${Math.random().toString(36).slice(2)}.cjs`);
  writeFileSync(tmp, script);
  try {
    return execSync(`node ${tmp}`, { cwd: projectRoot }).toString();
  } finally {
    unlinkSync(tmp);
  }
}

test.describe('report flow', () => {
  let listingId = '';

  test.beforeAll(() => {
    const out = runScript(`
      const { PrismaClient } = require('@prisma/client');
      const bcrypt = require('bcryptjs');
      const prisma = new PrismaClient();
      (async () => {
        const hash = await bcrypt.hash('reporter-pass', 12);
        await prisma.user.upsert({
          where: { email: 'reporter@example.com' },
          update: { passwordHash: hash, status: 'approved' },
          create: { email: 'reporter@example.com', passwordHash: hash, name: 'Reporter', phone: '1', status: 'approved' },
        });
        const owner = await prisma.user.upsert({
          where: { email: 'owner+report@example.com' },
          update: { name: 'Owner', status: 'approved' },
          create: { email: 'owner+report@example.com', passwordHash: 'x', name: 'Owner', phone: '1', status: 'approved' },
        });
        const l = await prisma.listing.create({
          data: {
            ownerId: owner.id,
            kind: 'product',
            source: 'member',
            title: 'Reportable test item',
            description: 'Una descripción de algo cuestionable.',
            category: 'TOOLS',
            priceCents: 100,
            isFree: false,
            state: 'active',
            images: { create: [{ path: 'uploads/2026/04/x.webp', sortOrder: 0 }] },
          },
        });
        process.stdout.write(l.id);
        await prisma.$disconnect();
      })();
    `);
    listingId = out.trim();
  });

  test('logged-in user can report a listing', async ({ page }) => {
    // Log in
    await page.goto('/login');
    await page.getByLabel(/correo/i).fill('reporter@example.com');
    await page.getByLabel(/contraseña/i).fill('reporter-pass');
    await page.getByRole('button', { name: /entrar/i }).click();
    await expect(page).toHaveURL('/');

    // Go to listing
    await page.goto(`/listing/${listingId}`);
    await expect(page.getByRole('heading', { name: /Reportable test item/i })).toBeVisible();

    // Click Reportar
    await page.getByRole('link', { name: /reportar publicación/i }).click();
    await expect(page).toHaveURL(new RegExp(`/listing/${listingId}/report$`));

    // Submit
    await page.getByLabel(/motivo/i).fill('contenido inapropiado');
    await page.getByRole('button', { name: /enviar reporte/i }).click();
    await expect(page.getByText(/gracias/i)).toBeVisible();
  });
});
```

- [ ] **Step 2: Run**

```bash
docker compose up -d db
npm run test:e2e
```

Expected: all existing + this new one pass.

- [ ] **Step 3: Commit**

```bash
git add tests/e2e/report-flow.spec.ts
git commit -m "test(e2e): report flow (login → listing → report → thanks)"
```

---

## Task 16: Plan 3a I4 followup — token-burn coverage

**Files:**
- Modify: `tests/integration/account-service.test.ts`

- [ ] **Step 1: Append a new test case** at the end of the `describe('account service', ...)` block:

```ts
  it('selfDeleteUser burns outstanding reset tokens', async () => {
    const u = await makeUser();
    await prisma.passwordResetToken.create({
      data: {
        userId: u.id,
        tokenHash: 'hash-1',
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    await selfDeleteUser({ userId: u.id });
    const row = await prisma.passwordResetToken.findFirstOrThrow({ where: { userId: u.id } });
    expect(row.consumedAt).not.toBeNull();
  });
```

(Make sure `beforeEach` already deletes `passwordResetToken` — it does, verified earlier.)

- [ ] **Step 2: Run** — `npm test -- tests/integration/account-service.test.ts` → 5/5 pass.

- [ ] **Step 3: Commit**

```bash
git add tests/integration/account-service.test.ts
git commit -m "test(account): cover selfDeleteUser token-burn branch (plan-3a I4)"
```

---

## Task 17: README update

**Files:**
- Modify: `README.md`

- [ ] **Step 1: Add admin-queues notes**

Inside the "Local development" section, after the "Account self-service" subsection, add:

```markdown
### Admin queues

- Admin-only — only visible with `is_admin=true`.
- **External services** at `/admin/external-services` (add plumbers, electricians, etc. as curated listings with `source=external`).
- **Suggestions** at `/admin/suggestions` (accept → pre-fills the external-service form; reject with an optional note).
- **Reports** at `/admin/reports` (hide listing, ban owner, or dismiss).
- **Audit log** at `/admin/audit` — read-only, every admin mutation lands here.
```

- [ ] **Step 2: Commit**

```bash
git add README.md
git commit -m "docs(readme): document admin queues"
```

---

## Task 18: Followups marker

**Files:**
- Create: `docs/superpowers/followups/plan-3b-review.md`

- [ ] **Step 1: Write the skeleton**

```markdown
# Plan 3b — Review Follow-ups

Items flagged during the final review of Plan 3b that we're carrying forward.

## Resolved / addressed during this plan

- Plan 2 I2 (reset rate-limit ordering) — Task 1.
- Plan 3a I4 (token-burn test coverage) — Task 16.

## Known deferred from prior plans

See `plan-1-review.md`, `plan-2-review.md`, `plan-3a-review.md` for items still standing.

## Tracked here

(Filled in after the final review.)
```

- [ ] **Step 2: Commit**

```bash
git add docs/superpowers/followups/plan-3b-review.md
git commit -m "docs(followups): create plan-3b review marker doc"
```

---

## Done

After all 18 tasks:

- Admins can manage curated external services from `/admin/external-services`.
- Vecinos can suggest providers at `/suggest-provider`; admins review at `/admin/suggestions`.
- Vecinos can report listings at `/listing/[id]/report`; admins triage at `/admin/reports` (hide / ban / dismiss).
- Every admin mutation lands in the audit log, viewable at `/admin/audit`.
- The admin dashboard has five counts (pending users, approved users, total, externals, suggestions, open reports).
- Two Plan 3a/2 follow-ups are retired.

## Plan 4 preview

- Help-hint `(?)` pattern across senior-facing forms.
- Real legal copy for terms/privacy.
- Accessibility audit.
- Prod Dockerfile tuning.
- Remaining tracked items across `docs/superpowers/followups/*.md`.
