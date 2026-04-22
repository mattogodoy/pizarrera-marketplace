# Listings Core — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship the core marketplace experience — approved neighbours can publish products for sale or giveaway and offer their own services, everyone can browse them from the home page, and listing owners can manage the lifecycle (sold / hidden / edited / deleted) from an `/account` page.

**Architecture:** Listings are stored in the single `listings` table already migrated in Plan 1, keyed by `kind ∈ {product, service}` and `source ∈ {member, external}`. Plan 2 only wires up member-source listings (external is Plan 3). The app has a public side (anonymous and authenticated browsing) and an authenticated-owner side. Images are resized to WebP via sharp and stored under a host volume mounted into the web container at `/app/storage/uploads`. Server actions and Zod schemas enforce every invariant (`state='sold'` only for products, `kind='service'` can't carry a price, category must match kind, etc.).

**Tech Stack:** (continuing from Plan 1) Next.js 16, React 19, TypeScript, Tailwind v4, Prisma 5, PostgreSQL 16, Auth.js v5 (JWT sessions), next-intl v4, Zod, sharp, Vitest + testcontainers, Playwright.

**Spec reference:** `docs/superpowers/specs/2026-04-21-pizarrera-marketplace-design.md`
**Prior plan:** `docs/superpowers/plans/2026-04-21-foundation-and-auth.md` (merged on master)

---

## Lessons carried from Plan 1 (reference this while implementing)

- **Next 16:** middleware lives in `src/proxy.ts` (already guarding `/admin/*`). Any DB-touching route that's server-rendered on demand needs `export const dynamic = 'force-dynamic'` or the build tries to pre-render without a database and crashes.
- **Tailwind v4** is CSS-first via `@theme`. All our tokens are in `src/app/globals.css`. Class names like `bg-primary`, `text-text-muted`, `bg-mint-soft` come from there.
- **Auth.js v5 + Credentials** requires JWT sessions (see `src/lib/auth.ts`). Revoke-on-every-request is done in the session callback.
- **Auth.js errors** are flattened to `CredentialsSignin` for security. Don't rely on thrown error messages surfacing to the client.
- **Server actions** are the correct way to trigger CSRF-protected mutations from forms. Raw `<form action="/api/...">` POSTs will fail CSRF on Auth.js endpoints; for our own endpoints the action-based approach keeps things uniform.
- **Zod v4** `.email()` is stricter than v3. We use a permissive regex in `src/features/auth/schema.ts`. Reuse the same shape for any email field in this plan.
- **Standalone output** (`next.config.ts`) means non-build files (the `src/` tree) are NOT in the runtime image. Any code reached at runtime must be compiled into `.next/`.
- **Env in build:** `src/lib/env.ts` skips Zod validation during `NEXT_PHASE=phase-production-build`. This is fine — validation still runs at request time.
- **Rate-limit** pattern: `src/lib/rate-limit.ts` exports a `limiters` object. Plan 2 adds the `createListing` gate to the listings create action.

---

## File structure (added by this plan)

```
src/
├─ features/
│  └─ listings/
│     ├─ categories.ts                      # enum + type guards + ordered display lists
│     ├─ schema.ts                          # Zod: create/update/search schemas
│     ├─ service.ts                         # createListing, updateListing, setState, deleteListing
│     ├─ queries.ts                         # listListings, getListingById, searchListings
│     └─ constants.ts                       # per-kind image caps, default page size
├─ lib/
│  └─ uploads.ts                            # sharp pipeline + MIME sniffing + UUID path
├─ app/
│  ├─ page.tsx                              # overwritten — home grid
│  ├─ products/
│  │  └─ page.tsx                           # kind=product pre-filter
│  ├─ services/
│  │  └─ page.tsx                           # kind=service pre-filter
│  ├─ listing/
│  │  └─ [id]/
│  │     └─ page.tsx                        # detail
│  ├─ new-listing/
│  │  ├─ page.tsx                           # server component shell
│  │  └─ NewListingForm.tsx                 # client component — multi-step form
│  ├─ account/
│  │  ├─ page.tsx                           # server component; lists + actions
│  │  └─ EditListingForm.tsx                # single-page edit (not multi-step)
│  └─ api/
│     └─ uploads/
│        └─ route.ts                        # POST handler
├─ components/
│  └─ listings/
│     ├─ ListingCard.tsx
│     ├─ FilterBar.tsx
│     ├─ PhotoCarousel.tsx
│     └─ EmptyState.tsx
└─ messages/
   └─ es.json                               # extended with listings.*, categories.*

tests/
├─ unit/
│  ├─ listings-schema.test.ts
│  ├─ listings-categories.test.ts
│  └─ uploads.test.ts
└─ integration/
   ├─ listing-crud.test.ts
   └─ listing-queries.test.ts

tests/e2e/
└─ listing-flow.spec.ts                     # new smoke: login → create → visible on home
```

### File responsibilities

- `features/listings/categories.ts` is the single source of truth for allowed category keys, per-kind filtering, and display ordering. UI never hard-codes keys.
- `features/listings/schema.ts` centralises all Zod shapes for listing input. Invariants that cross fields (category ∈ valid-for-kind, service-has-no-price, etc.) live here as `.superRefine` checks.
- `features/listings/service.ts` holds domain logic. Actions and queries are NOT in here — keep service unit-testable without HTTP/Next imports.
- `features/listings/queries.ts` is read-only; no mutations.
- `lib/uploads.ts` is pure: takes a `File`, returns `{ path, width, height }`. No Next.js imports.
- `api/uploads/route.ts` wraps `uploads.ts` with auth + rate-limit + request parsing.
- The multi-step form state lives in the client component; persistence is a `useSyncExternalStore` adapter over `localStorage` keyed by `"pizarrera:new-listing:draft"`.

---

## Conventions

- **TDD where testable in isolation** (schemas, categories, uploads lib, service layer). UI/page components are manually verified via `npm run build` plus one Playwright E2E.
- **Commits at each task boundary.** No Claude co-author.
- **All user-visible strings through `next-intl`.** Extending `es.json` is part of the tasks that introduce new strings.
- **Pagination: skipped for Plan 2.** Default page size 50, hard cap 100. Plan 4 polish adds "load more".

---

## Task 1: Categories enum and i18n keys

**Files:**
- Create: `src/features/listings/categories.ts`
- Modify: `src/messages/es.json`
- Test: `tests/unit/listings-categories.test.ts`

- [ ] **Step 1: Write the failing test** — `tests/unit/listings-categories.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import {
  PRODUCT_CATEGORIES,
  SERVICE_CATEGORIES,
  isValidCategoryForKind,
} from '@/features/listings/categories';

describe('categories', () => {
  it('product list includes OTHER and is non-empty', () => {
    expect(PRODUCT_CATEGORIES).toContain('OTHER');
    expect(PRODUCT_CATEGORIES.length).toBeGreaterThan(3);
  });

  it('service list includes OTHER', () => {
    expect(SERVICE_CATEGORIES).toContain('OTHER');
  });

  it('validates category belongs to the right kind', () => {
    expect(isValidCategoryForKind('FURNITURE', 'product')).toBe(true);
    expect(isValidCategoryForKind('FURNITURE', 'service')).toBe(false);
    expect(isValidCategoryForKind('GARDENING', 'service')).toBe(true);
    expect(isValidCategoryForKind('GARDENING', 'product')).toBe(false);
    expect(isValidCategoryForKind('UNKNOWN', 'product')).toBe(false);
  });
});
```

Run: `SKIP_DB=1 npm test -- tests/unit/listings-categories.test.ts` → FAIL.

- [ ] **Step 2: Write `src/features/listings/categories.ts`**

```ts
export const PRODUCT_CATEGORIES = [
  'FURNITURE',
  'APPLIANCES',
  'CLOTHING',
  'TOOLS',
  'TOYS',
  'BOOKS',
  'OTHER',
] as const;

export const SERVICE_CATEGORIES = [
  'GARDENING',
  'ELECTRICAL_PLUMBING',
  'CLEANING',
  'REPAIRS',
  'CARE',
  'OTHER',
] as const;

export type ProductCategory = typeof PRODUCT_CATEGORIES[number];
export type ServiceCategory = typeof SERVICE_CATEGORIES[number];
export type ListingKind = 'product' | 'service';

export function isValidCategoryForKind(category: string, kind: ListingKind): boolean {
  const list: readonly string[] = kind === 'product' ? PRODUCT_CATEGORIES : SERVICE_CATEGORIES;
  return list.includes(category);
}

export function categoriesFor(kind: ListingKind): readonly string[] {
  return kind === 'product' ? PRODUCT_CATEGORIES : SERVICE_CATEGORIES;
}
```

Run tests → PASS.

- [ ] **Step 3: Extend `src/messages/es.json`** with category display names

Add the following keys inside the top-level object (at any position; keep alphabetical or colocated with other listing keys):

```json
"categories": {
  "product": {
    "FURNITURE": "Muebles",
    "APPLIANCES": "Electrodomésticos",
    "CLOTHING": "Ropa",
    "TOOLS": "Herramientas",
    "TOYS": "Juguetes",
    "BOOKS": "Libros",
    "OTHER": "Otros"
  },
  "service": {
    "GARDENING": "Jardinería",
    "ELECTRICAL_PLUMBING": "Electricidad / Fontanería",
    "CLEANING": "Limpieza",
    "REPAIRS": "Reparaciones",
    "CARE": "Cuidado",
    "OTHER": "Otros"
  }
}
```

- [ ] **Step 4: Commit**

```bash
git add src/features/listings/categories.ts tests/unit/listings-categories.test.ts src/messages/es.json
git commit -m "feat(listings): category enums and display names"
```

---

## Task 2: Listing constants

**Files:**
- Create: `src/features/listings/constants.ts`

- [ ] **Step 1: Write `constants.ts`**

```ts
export const MAX_IMAGES = { product: 5, service: 3 } as const;
export const DEFAULT_PAGE_SIZE = 50;
export const MAX_PAGE_SIZE = 100;
export const IMAGE_MAX_DIMENSION = 1600;     // px on the long edge
export const IMAGE_WEBP_QUALITY = 80;
export const IMAGE_MAX_UPLOAD_BYTES = 10 * 1024 * 1024;  // 10 MB
```

- [ ] **Step 2: Commit**

```bash
git add src/features/listings/constants.ts
git commit -m "feat(listings): shared constants"
```

---

## Task 3: Listing Zod schemas with cross-field invariants

**Files:**
- Create: `src/features/listings/schema.ts`
- Test: `tests/unit/listings-schema.test.ts`

- [ ] **Step 1: Failing test** — `tests/unit/listings-schema.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import {
  createListingSchema,
  updateListingSchema,
  listingSearchSchema,
} from '@/features/listings/schema';

describe('createListingSchema', () => {
  const basePhoto = { path: 'uploads/2026/04/abc.webp', sortOrder: 0 };
  const baseProduct = {
    kind: 'product' as const,
    title: 'Bicicleta de montaña',
    description: 'Funciona bien, casi nueva.',
    category: 'TOOLS',
    priceCents: 12000,
    isFree: false,
    images: [basePhoto],
  };
  const baseService = {
    kind: 'service' as const,
    title: 'Arreglo jardines',
    description: 'Poda y mantenimiento general.',
    category: 'GARDENING',
    priceCents: null,
    isFree: false,
    images: [basePhoto],
  };

  it('accepts a valid product', () => {
    expect(createListingSchema.safeParse(baseProduct).success).toBe(true);
  });

  it('accepts a free product with priceCents = null', () => {
    expect(
      createListingSchema.safeParse({ ...baseProduct, priceCents: null, isFree: true }).success,
    ).toBe(true);
  });

  it('accepts a valid service', () => {
    expect(createListingSchema.safeParse(baseService).success).toBe(true);
  });

  it('rejects a service with a price', () => {
    const r = createListingSchema.safeParse({ ...baseService, priceCents: 1000 });
    expect(r.success).toBe(false);
  });

  it('rejects a free product that still has a price', () => {
    const r = createListingSchema.safeParse({ ...baseProduct, isFree: true });
    expect(r.success).toBe(false);
  });

  it('rejects a product with a service category', () => {
    const r = createListingSchema.safeParse({ ...baseProduct, category: 'GARDENING' });
    expect(r.success).toBe(false);
  });

  it('rejects zero images', () => {
    const r = createListingSchema.safeParse({ ...baseProduct, images: [] });
    expect(r.success).toBe(false);
  });

  it('rejects too many images for a service (> 3)', () => {
    const tooMany = Array.from({ length: 4 }, (_, i) => ({ ...basePhoto, sortOrder: i }));
    const r = createListingSchema.safeParse({ ...baseService, images: tooMany });
    expect(r.success).toBe(false);
  });

  it('rejects too many images for a product (> 5)', () => {
    const tooMany = Array.from({ length: 6 }, (_, i) => ({ ...basePhoto, sortOrder: i }));
    const r = createListingSchema.safeParse({ ...baseProduct, images: tooMany });
    expect(r.success).toBe(false);
  });
});

describe('listingSearchSchema', () => {
  it('parses empty input', () => {
    const r = listingSearchSchema.safeParse({});
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.sort).toBe('newest');
  });

  it('coerces string price range into numbers', () => {
    const r = listingSearchSchema.safeParse({ minPrice: '100', maxPrice: '500' });
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.minPrice).toBe(100);
      expect(r.data.maxPrice).toBe(500);
    }
  });
});
```

Run: `SKIP_DB=1 npm test -- tests/unit/listings-schema.test.ts` → FAIL.

- [ ] **Step 2: Write `src/features/listings/schema.ts`**

```ts
import { z } from 'zod';
import { isValidCategoryForKind, PRODUCT_CATEGORIES, SERVICE_CATEGORIES } from './categories';
import { MAX_IMAGES } from './constants';

const imageSchema = z.object({
  path: z.string().trim().min(1).max(500),
  sortOrder: z.number().int().min(0),
});

const commonFields = {
  title: z.string().trim().min(3, 'Mínimo 3 caracteres').max(120),
  description: z.string().trim().min(10, 'Mínimo 10 caracteres').max(4000),
  category: z.string().trim().min(1),
  images: z.array(imageSchema).min(1, 'Al menos una foto'),
};

const productShape = z.object({
  ...commonFields,
  kind: z.literal('product'),
  priceCents: z.number().int().nonnegative().nullable(),
  isFree: z.boolean(),
});

const serviceShape = z.object({
  ...commonFields,
  kind: z.literal('service'),
  priceCents: z.null(),
  isFree: z.literal(false),
});

const base = z.discriminatedUnion('kind', [productShape, serviceShape]);

export const createListingSchema = base.superRefine((data, ctx) => {
  if (!isValidCategoryForKind(data.category, data.kind)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['category'],
      message: 'Categoría inválida para este tipo',
    });
  }
  const maxImgs = MAX_IMAGES[data.kind];
  if (data.images.length > maxImgs) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['images'],
      message: `Máximo ${maxImgs} fotos`,
    });
  }
  if (data.kind === 'product') {
    if (data.isFree && data.priceCents !== null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['priceCents'],
        message: 'Un artículo gratis no puede tener precio',
      });
    }
    if (!data.isFree && data.priceCents === null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['priceCents'],
        message: 'Poné un precio o marcá como gratis',
      });
    }
  }
});

export type CreateListingInput = z.infer<typeof createListingSchema>;

export const updateListingSchema = createListingSchema;
export type UpdateListingInput = CreateListingInput;

// Exports used by the home/list pages.
export const listingSearchSchema = z.object({
  q: z.string().trim().min(1).max(120).optional(),
  kind: z.enum(['product', 'service']).optional(),
  category: z.string().trim().min(1).optional(),
  minPrice: z.coerce.number().int().nonnegative().optional(),
  maxPrice: z.coerce.number().int().nonnegative().optional(),
  onlyFree: z.coerce.boolean().optional(),
  sort: z.enum(['newest', 'priceAsc', 'priceDesc']).default('newest'),
});

export type ListingSearch = z.infer<typeof listingSearchSchema>;

export const ALLOWED_PRODUCT_CATEGORIES: readonly string[] = PRODUCT_CATEGORIES;
export const ALLOWED_SERVICE_CATEGORIES: readonly string[] = SERVICE_CATEGORIES;
```

Run tests → PASS.

- [ ] **Step 3: Commit**

```bash
git add src/features/listings/schema.ts tests/unit/listings-schema.test.ts
git commit -m "feat(listings): zod schemas with cross-field invariants"
```

---

## Task 4: Uploads library (sharp + MIME sniff)

**Files:**
- Create: `src/lib/uploads.ts`
- Test: `tests/unit/uploads.test.ts`
- Create test fixture: `tests/fixtures/pixel.png` (committed — 1×1 red PNG, see step 1)

- [ ] **Step 1: Generate the test fixture**

```bash
mkdir -p tests/fixtures
# 1×1 red PNG, base64-decoded to disk
node -e "require('fs').writeFileSync('tests/fixtures/pixel.png', Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADklEQVR4nGNg+M+ABwAABwABvI2bZQAAAABJRU5ErkJggg==', 'base64'))"
```

- [ ] **Step 2: Failing test** — `tests/unit/uploads.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { storeUpload, isAcceptableImageMime } from '@/lib/uploads';

describe('isAcceptableImageMime', () => {
  it('allows jpeg/png/webp/heic', () => {
    expect(isAcceptableImageMime('image/jpeg')).toBe(true);
    expect(isAcceptableImageMime('image/png')).toBe(true);
    expect(isAcceptableImageMime('image/webp')).toBe(true);
    expect(isAcceptableImageMime('image/heic')).toBe(true);
  });

  it('rejects everything else', () => {
    expect(isAcceptableImageMime('image/gif')).toBe(false);
    expect(isAcceptableImageMime('application/pdf')).toBe(false);
    expect(isAcceptableImageMime('text/html')).toBe(false);
  });
});

describe('storeUpload', () => {
  it('accepts a png and writes a webp to the storage root', async () => {
    const buf = await readFile(path.join(__dirname, '..', 'fixtures', 'pixel.png'));
    const storage = await (await import('node:fs/promises')).mkdtemp('/tmp/uploads-');
    const r = await storeUpload({ buffer: buf, filename: 'pixel.png', storageRoot: storage });
    expect(r.path.endsWith('.webp')).toBe(true);
    expect(r.width).toBe(1);
    expect(r.height).toBe(1);
  });

  it('rejects a non-image buffer', async () => {
    const bad = Buffer.from('<!doctype html><html></html>', 'utf8');
    const storage = await (await import('node:fs/promises')).mkdtemp('/tmp/uploads-');
    await expect(
      storeUpload({ buffer: bad, filename: 'x.html', storageRoot: storage }),
    ).rejects.toThrow(/unsupported/i);
  });
});
```

Run: `SKIP_DB=1 npm test -- tests/unit/uploads.test.ts` → FAIL.

- [ ] **Step 3: Write `src/lib/uploads.ts`**

```ts
import sharp from 'sharp';
import { mkdir, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { IMAGE_MAX_DIMENSION, IMAGE_WEBP_QUALITY } from '@/features/listings/constants';

const ACCEPTED = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/heic']);

export function isAcceptableImageMime(mime: string): boolean {
  return ACCEPTED.has(mime);
}

export type StoredImage = {
  path: string;      // relative to storageRoot, forward-slash
  width: number;
  height: number;
  bytes: number;
};

export async function storeUpload(args: {
  buffer: Buffer;
  filename: string;
  storageRoot: string;
}): Promise<StoredImage> {
  // Let sharp handle MIME sniffing — metadata() throws on unsupported inputs.
  let metadata: sharp.Metadata;
  try {
    metadata = await sharp(args.buffer).metadata();
  } catch {
    throw new Error('Unsupported image format');
  }
  if (!metadata.format || !['jpeg', 'png', 'webp', 'heif'].includes(metadata.format)) {
    throw new Error('Unsupported image format');
  }

  const pipeline = sharp(args.buffer)
    .rotate()                                          // apply EXIF orientation then strip it
    .resize({ width: IMAGE_MAX_DIMENSION, height: IMAGE_MAX_DIMENSION, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: IMAGE_WEBP_QUALITY });

  const { data, info } = await pipeline.toBuffer({ resolveWithObject: true });

  const now = new Date();
  const year = String(now.getUTCFullYear());
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  const filename = `${randomUUID()}.webp`;
  const rel = `uploads/${year}/${month}/${filename}`;
  const abs = path.join(args.storageRoot, rel);
  await mkdir(path.dirname(abs), { recursive: true });
  await writeFile(abs, data);

  return { path: rel, width: info.width, height: info.height, bytes: info.size };
}
```

Run tests → PASS.

- [ ] **Step 4: Commit**

```bash
git add src/lib/uploads.ts tests/unit/uploads.test.ts tests/fixtures/pixel.png
git commit -m "feat(uploads): sharp pipeline with MIME sniff and webp output"
```

---

## Task 5: Upload API route + storage volume serving

**Files:**
- Create: `src/app/api/uploads/route.ts`
- Create: `src/app/uploads/[...path]/route.ts` — serves files back out
- Modify: `docker-compose.yml` (volume mount path reminder; no changes if already `/app/storage/uploads`)

- [ ] **Step 1: Add an `upload` rate limiter** — modify `src/lib/rate-limit.ts`, extending the existing `limiters` object with one more entry:

```ts
export const limiters = {
  signup: createRateLimiter({ limit: 3, windowMs: 60 * 60 * 1000 }),
  login: createRateLimiter({ limit: 5, windowMs: 5 * 60 * 1000 }),
  passwordReset: createRateLimiter({ limit: 3, windowMs: 60 * 60 * 1000 }),
  suggestion: createRateLimiter({ limit: 5, windowMs: 60 * 60 * 1000 }),
  createListing: createRateLimiter({ limit: 20, windowMs: 60 * 60 * 1000 }),
  upload: createRateLimiter({ limit: 100, windowMs: 60 * 60 * 1000 }),
};
```

- [ ] **Step 2: `src/app/api/uploads/route.ts`**

```ts
import { NextResponse } from 'next/server';
import path from 'node:path';
import { auth } from '@/lib/auth';
import { limiters } from '@/lib/rate-limit';
import { storeUpload, isAcceptableImageMime } from '@/lib/uploads';
import { IMAGE_MAX_UPLOAD_BYTES } from '@/features/listings/constants';

const storageRoot = path.resolve(process.cwd(), 'storage');

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || 'unknown';
  const gate = limiters.upload.check(`${session.user.id}:${ip}`);
  if (!gate.allowed) return NextResponse.json({ error: 'rate_limited' }, { status: 429 });

  const form = await req.formData();
  const file = form.get('file');
  if (!(file instanceof File)) return NextResponse.json({ error: 'file_missing' }, { status: 400 });
  if (file.size > IMAGE_MAX_UPLOAD_BYTES) {
    return NextResponse.json({ error: 'file_too_large' }, { status: 413 });
  }
  if (file.type && !isAcceptableImageMime(file.type)) {
    return NextResponse.json({ error: 'bad_mime' }, { status: 415 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  try {
    const stored = await storeUpload({ buffer, filename: file.name, storageRoot });
    return NextResponse.json(stored);
  } catch {
    return NextResponse.json({ error: 'invalid_image' }, { status: 400 });
  }
}
```

- [ ] **Step 3: `src/app/uploads/[...path]/route.ts`** — serve stored files

```ts
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { NextResponse } from 'next/server';

const storageRoot = path.resolve(process.cwd(), 'storage');

export async function GET(_req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const { path: segments } = await ctx.params;
  const rel = path.join('uploads', ...segments);
  const abs = path.join(storageRoot, rel);

  // Path traversal guard.
  if (!abs.startsWith(path.join(storageRoot, 'uploads') + path.sep)) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  let s;
  try {
    s = await stat(abs);
    if (!s.isFile()) return new NextResponse('Not found', { status: 404 });
  } catch {
    return new NextResponse('Not found', { status: 404 });
  }

  const data = await readFile(abs);
  return new NextResponse(new Uint8Array(data), {
    headers: {
      'Content-Type': 'image/webp',
      'Content-Length': String(s.size),
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
}
```

- [ ] **Step 4: Build-time verification** — `npm run build` succeeds.

- [ ] **Step 5: Commit**

```bash
git add src/lib/rate-limit.ts src/app/api/uploads/route.ts src/app/uploads
git commit -m "feat(uploads): POST endpoint + file-serving route + upload limiter"
```

---

## Task 6: Listing service (create / update / setState / delete)

**Files:**
- Create: `src/features/listings/service.ts`
- Test: `tests/integration/listing-crud.test.ts`

- [ ] **Step 1: Failing integration test** — `tests/integration/listing-crud.test.ts`:

```ts
import { describe, it, expect, beforeEach } from 'vitest';
import { prisma } from '@/lib/db';
import {
  createListing,
  updateListing,
  setListingState,
  deleteListing,
} from '@/features/listings/service';

async function makeUser() {
  return prisma.user.create({
    data: { email: `u+${Math.random()}@a.a`, passwordHash: 'x', name: 'U', phone: '1', status: 'approved' },
  });
}

const baseProduct = {
  kind: 'product' as const,
  title: 'Bicicleta',
  description: 'Funciona bien.',
  category: 'TOOLS',
  priceCents: 12000,
  isFree: false,
  images: [{ path: 'uploads/2026/04/a.webp', sortOrder: 0 }],
};

describe('listing service', () => {
  beforeEach(async () => {
    await prisma.listingImage.deleteMany();
    await prisma.listing.deleteMany();
    await prisma.adminAction.deleteMany();
    await prisma.user.deleteMany();
  });

  it('creates a product with images', async () => {
    const u = await makeUser();
    const r = await createListing({ ownerId: u.id, input: baseProduct });
    expect(r.kind).toBe('product');
    expect(r.state).toBe('active');
    const imgs = await prisma.listingImage.findMany({ where: { listingId: r.id } });
    expect(imgs.length).toBe(1);
  });

  it('updates a listing and replaces images', async () => {
    const u = await makeUser();
    const created = await createListing({ ownerId: u.id, input: baseProduct });
    const updated = await updateListing({
      ownerId: u.id,
      listingId: created.id,
      input: {
        ...baseProduct,
        title: 'Bicicleta editada',
        images: [
          { path: 'uploads/2026/04/b.webp', sortOrder: 0 },
          { path: 'uploads/2026/04/c.webp', sortOrder: 1 },
        ],
      },
    });
    expect(updated.title).toBe('Bicicleta editada');
    const imgs = await prisma.listingImage.findMany({ where: { listingId: created.id }, orderBy: { sortOrder: 'asc' } });
    expect(imgs.map((i) => i.path)).toEqual(['uploads/2026/04/b.webp', 'uploads/2026/04/c.webp']);
  });

  it('refuses to update a listing that is not yours', async () => {
    const a = await makeUser();
    const b = await makeUser();
    const created = await createListing({ ownerId: a.id, input: baseProduct });
    await expect(
      updateListing({ ownerId: b.id, listingId: created.id, input: baseProduct }),
    ).rejects.toThrow();
  });

  it('marks a product sold, hides it, and rejects sold on services', async () => {
    const u = await makeUser();
    const p = await createListing({ ownerId: u.id, input: baseProduct });
    await setListingState({ ownerId: u.id, listingId: p.id, state: 'sold' });
    expect((await prisma.listing.findUniqueOrThrow({ where: { id: p.id } })).state).toBe('sold');
    await setListingState({ ownerId: u.id, listingId: p.id, state: 'hidden' });
    expect((await prisma.listing.findUniqueOrThrow({ where: { id: p.id } })).state).toBe('hidden');

    const service = await createListing({
      ownerId: u.id,
      input: {
        kind: 'service',
        title: 'Jardinería',
        description: 'Poda.',
        category: 'GARDENING',
        priceCents: null,
        isFree: false,
        images: [{ path: 'uploads/2026/04/s.webp', sortOrder: 0 }],
      },
    });
    await expect(
      setListingState({ ownerId: u.id, listingId: service.id, state: 'sold' }),
    ).rejects.toThrow();
  });

  it('deletes a listing and cascades images', async () => {
    const u = await makeUser();
    const p = await createListing({ ownerId: u.id, input: baseProduct });
    await deleteListing({ ownerId: u.id, listingId: p.id });
    expect(await prisma.listing.count()).toBe(0);
    expect(await prisma.listingImage.count()).toBe(0);
  });
});
```

Run: `npm test -- tests/integration/listing-crud.test.ts` → FAIL.

- [ ] **Step 2: Write `src/features/listings/service.ts`**

```ts
import { prisma } from '@/lib/db';
import type { Listing, ListingState } from '@prisma/client';
import { createListingSchema, type CreateListingInput } from './schema';

async function assertOwnership(ownerId: string, listingId: string) {
  const listing = await prisma.listing.findUnique({
    where: { id: listingId },
    select: { id: true, ownerId: true, kind: true },
  });
  if (!listing) throw new Error('not_found');
  if (listing.ownerId !== ownerId) throw new Error('forbidden');
  return listing;
}

export async function createListing(args: {
  ownerId: string;
  input: CreateListingInput;
}): Promise<Listing> {
  const input = createListingSchema.parse(args.input);
  return prisma.listing.create({
    data: {
      ownerId: args.ownerId,
      source: 'member',
      kind: input.kind,
      title: input.title,
      description: input.description,
      category: input.category,
      priceCents: input.kind === 'product' ? input.priceCents : null,
      isFree: input.kind === 'product' ? input.isFree : false,
      state: 'active',
      images: {
        createMany: {
          data: input.images.map((img, i) => ({ path: img.path, sortOrder: i })),
        },
      },
    },
  });
}

export async function updateListing(args: {
  ownerId: string;
  listingId: string;
  input: CreateListingInput;
}): Promise<Listing> {
  await assertOwnership(args.ownerId, args.listingId);
  const input = createListingSchema.parse(args.input);
  return prisma.$transaction(async (tx) => {
    await tx.listingImage.deleteMany({ where: { listingId: args.listingId } });
    const updated = await tx.listing.update({
      where: { id: args.listingId },
      data: {
        kind: input.kind,
        title: input.title,
        description: input.description,
        category: input.category,
        priceCents: input.kind === 'product' ? input.priceCents : null,
        isFree: input.kind === 'product' ? input.isFree : false,
        images: {
          createMany: {
            data: input.images.map((img, i) => ({ path: img.path, sortOrder: i })),
          },
        },
      },
    });
    return updated;
  });
}

export async function setListingState(args: {
  ownerId: string;
  listingId: string;
  state: ListingState;
}): Promise<Listing> {
  const current = await assertOwnership(args.ownerId, args.listingId);
  if (args.state === 'sold' && current.kind !== 'product') {
    throw new Error('sold_only_for_products');
  }
  return prisma.listing.update({
    where: { id: args.listingId },
    data: { state: args.state },
  });
}

export async function deleteListing(args: {
  ownerId: string;
  listingId: string;
}): Promise<void> {
  await assertOwnership(args.ownerId, args.listingId);
  await prisma.listing.delete({ where: { id: args.listingId } });
}
```

Run tests → PASS.

- [ ] **Step 3: Commit**

```bash
git add src/features/listings/service.ts tests/integration/listing-crud.test.ts
git commit -m "feat(listings): CRUD service with ownership + invariants"
```

---

## Task 7: Listing queries (list, search, getById)

**Files:**
- Create: `src/features/listings/queries.ts`
- Test: `tests/integration/listing-queries.test.ts`

- [ ] **Step 1: Failing test** — `tests/integration/listing-queries.test.ts`:

```ts
import { describe, it, expect, beforeEach } from 'vitest';
import { prisma } from '@/lib/db';
import { createListing } from '@/features/listings/service';
import { listListings, getListingById, searchListings } from '@/features/listings/queries';

async function makeUser(email = `u+${Math.random()}@a.a`) {
  return prisma.user.create({
    data: { email, passwordHash: 'x', name: 'U', phone: '1', status: 'approved' },
  });
}

const baseProduct = {
  kind: 'product' as const,
  description: 'Descripción larga de prueba.',
  category: 'TOOLS',
  priceCents: 0,
  isFree: false,
  images: [{ path: 'uploads/2026/04/a.webp', sortOrder: 0 }],
};

describe('listing queries', () => {
  beforeEach(async () => {
    await prisma.listingImage.deleteMany();
    await prisma.listing.deleteMany();
    await prisma.adminAction.deleteMany();
    await prisma.user.deleteMany();
  });

  it('lists active listings newest first by default', async () => {
    const u = await makeUser();
    await createListing({ ownerId: u.id, input: { ...baseProduct, title: 'Bicicleta vieja', priceCents: 50 } });
    const later = await createListing({ ownerId: u.id, input: { ...baseProduct, title: 'Bicicleta nueva', priceCents: 100 } });
    const rows = await listListings({});
    expect(rows[0]!.id).toBe(later.id);
  });

  it('filters by kind and category', async () => {
    const u = await makeUser();
    await createListing({ ownerId: u.id, input: { ...baseProduct, title: 'A', priceCents: 100 } });
    await createListing({
      ownerId: u.id,
      input: {
        kind: 'service',
        title: 'Jardín',
        description: 'Poda semanal',
        category: 'GARDENING',
        priceCents: null,
        isFree: false,
        images: [{ path: 'uploads/2026/04/s.webp', sortOrder: 0 }],
      },
    });
    const services = await listListings({ kind: 'service' });
    expect(services.every((l) => l.kind === 'service')).toBe(true);
    const gardening = await listListings({ kind: 'service', category: 'GARDENING' });
    expect(gardening.length).toBe(1);
  });

  it('sorts by price asc / desc', async () => {
    const u = await makeUser();
    await createListing({ ownerId: u.id, input: { ...baseProduct, title: 'Mid', priceCents: 500 } });
    await createListing({ ownerId: u.id, input: { ...baseProduct, title: 'Cheap', priceCents: 100 } });
    await createListing({ ownerId: u.id, input: { ...baseProduct, title: 'Pricey', priceCents: 5000 } });
    const asc = await listListings({ sort: 'priceAsc' });
    expect(asc.map((l) => l.title)).toEqual(['Cheap', 'Mid', 'Pricey']);
    const desc = await listListings({ sort: 'priceDesc' });
    expect(desc.map((l) => l.title)).toEqual(['Pricey', 'Mid', 'Cheap']);
  });

  it('searches title and description case-insensitively', async () => {
    const u = await makeUser();
    await createListing({ ownerId: u.id, input: { ...baseProduct, title: 'Bicicleta', priceCents: 100 } });
    await createListing({ ownerId: u.id, input: { ...baseProduct, title: 'Martillo', priceCents: 100 } });
    const results = await searchListings({ q: 'BICI' });
    expect(results.length).toBe(1);
    expect(results[0]!.title).toBe('Bicicleta');
  });

  it('getListingById returns images sorted', async () => {
    const u = await makeUser();
    const created = await createListing({
      ownerId: u.id,
      input: {
        ...baseProduct,
        title: 'Mesa',
        priceCents: 100,
        images: [
          { path: 'uploads/2026/04/z.webp', sortOrder: 2 },
          { path: 'uploads/2026/04/a.webp', sortOrder: 0 },
          { path: 'uploads/2026/04/m.webp', sortOrder: 1 },
        ],
      },
    });
    const r = await getListingById(created.id);
    expect(r?.images.map((i) => i.path)).toEqual([
      'uploads/2026/04/a.webp',
      'uploads/2026/04/m.webp',
      'uploads/2026/04/z.webp',
    ]);
  });

  it('excludes hidden and deleted-owner listings from the public list', async () => {
    const u = await makeUser();
    const active = await createListing({ ownerId: u.id, input: { ...baseProduct, title: 'Visible', priceCents: 100 } });
    const hidden = await createListing({ ownerId: u.id, input: { ...baseProduct, title: 'Hidden', priceCents: 100 } });
    await prisma.listing.update({ where: { id: hidden.id }, data: { state: 'hidden' } });
    const rows = await listListings({});
    expect(rows.map((r) => r.id)).toEqual([active.id]);
  });
});
```

Run: `npm test -- tests/integration/listing-queries.test.ts` → FAIL.

- [ ] **Step 2: Write `src/features/listings/queries.ts`**

```ts
import { prisma } from '@/lib/db';
import type { Prisma } from '@prisma/client';
import type { ListingSearch } from './schema';
import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE } from './constants';

const LIST_INCLUDE = {
  images: { orderBy: { sortOrder: 'asc' } },
  owner: { select: { id: true, name: true } },
} satisfies Prisma.ListingInclude;

function buildWhere(opts: Partial<ListingSearch>): Prisma.ListingWhereInput {
  const where: Prisma.ListingWhereInput = {
    state: { in: ['active', 'sold'] },              // hidden excluded from public lists
  };
  if (opts.kind) where.kind = opts.kind;
  if (opts.category) where.category = opts.category;
  if (opts.onlyFree) where.isFree = true;
  if (typeof opts.minPrice === 'number') {
    where.priceCents = { ...(where.priceCents as object), gte: opts.minPrice };
  }
  if (typeof opts.maxPrice === 'number') {
    where.priceCents = { ...(where.priceCents as object), lte: opts.maxPrice };
  }
  if (opts.q) {
    where.OR = [
      { title: { contains: opts.q, mode: 'insensitive' } },
      { description: { contains: opts.q, mode: 'insensitive' } },
    ];
  }
  return where;
}

function buildOrderBy(sort: ListingSearch['sort'] = 'newest'): Prisma.ListingOrderByWithRelationInput[] {
  if (sort === 'priceAsc') return [{ priceCents: 'asc' }, { createdAt: 'desc' }];
  if (sort === 'priceDesc') return [{ priceCents: 'desc' }, { createdAt: 'desc' }];
  return [{ createdAt: 'desc' }];
}

export async function listListings(opts: Partial<ListingSearch> = {}, limit = DEFAULT_PAGE_SIZE) {
  return prisma.listing.findMany({
    where: buildWhere(opts),
    orderBy: buildOrderBy(opts.sort),
    include: LIST_INCLUDE,
    take: Math.min(Math.max(limit, 1), MAX_PAGE_SIZE),
  });
}

export async function searchListings(opts: Partial<ListingSearch> & { q?: string }, limit = DEFAULT_PAGE_SIZE) {
  return listListings(opts, limit);
}

export async function getListingById(id: string) {
  return prisma.listing.findUnique({
    where: { id },
    include: {
      images: { orderBy: { sortOrder: 'asc' } },
      owner: { select: { id: true, name: true, phone: true, email: true, address: true, status: true } },
    },
  });
}

export async function listOwnListings(ownerId: string) {
  return prisma.listing.findMany({
    where: { ownerId },
    orderBy: [{ state: 'asc' }, { createdAt: 'desc' }],
    include: LIST_INCLUDE,
  });
}
```

Run tests → PASS.

- [ ] **Step 3: Commit**

```bash
git add src/features/listings/queries.ts tests/integration/listing-queries.test.ts
git commit -m "feat(listings): queries (list, search, byId, own)"
```

---

## Task 8: Listing card, filter bar, empty state components

**Files:**
- Create: `src/components/listings/ListingCard.tsx`
- Create: `src/components/listings/FilterBar.tsx`
- Create: `src/components/listings/EmptyState.tsx`
- Modify: `src/messages/es.json`

- [ ] **Step 1: Extend `src/messages/es.json`** — add the `listings` block at the top level (merge if already partially present):

```json
"listings": {
  "emptyHome": "Todavía no hay publicaciones. ¡Publicá la primera!",
  "emptySearch": "No encontramos nada que coincida con tu búsqueda.",
  "filters": {
    "all": "Todos",
    "products": "Productos",
    "services": "Servicios",
    "search": "Buscar productos o servicios…",
    "onlyFree": "Sólo gratis",
    "minPrice": "Precio mínimo",
    "maxPrice": "Precio máximo",
    "sort": "Ordenar",
    "sortNewest": "Más recientes",
    "sortPriceAsc": "Precio: menor a mayor",
    "sortPriceDesc": "Precio: mayor a menor",
    "clear": "Limpiar filtros",
    "apply": "Aplicar"
  },
  "card": {
    "free": "Gratis",
    "consult": "Consultar",
    "sold": "Vendido",
    "hidden": "Oculto"
  }
}
```

- [ ] **Step 2: `ListingCard.tsx`**

```tsx
import Image from 'next/image';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

type Image = { path: string; sortOrder: number };
type Props = {
  listing: {
    id: string;
    kind: 'product' | 'service';
    title: string;
    priceCents: number | null;
    isFree: boolean;
    state: 'active' | 'sold' | 'hidden';
    category: string;
    createdAt: Date;
    images: Image[];
    owner: { id: string; name: string } | null;
  };
};

export async function ListingCard({ listing }: Props) {
  const t = await getTranslations('listings.card');
  const cat = await getTranslations(`categories.${listing.kind}`);
  const cover = listing.images[0];
  const price =
    listing.kind === 'service'
      ? t('consult')
      : listing.isFree
        ? t('free')
        : formatPrice(listing.priceCents ?? 0);

  return (
    <Link
      href={`/listing/${listing.id}`}
      className="block rounded-2xl bg-surface shadow-sm hover:shadow-md transition overflow-hidden"
    >
      <div className="aspect-[16/10] bg-mint-soft relative">
        {cover && (
          <Image
            src={`/${cover.path}`}
            alt={listing.title}
            fill
            sizes="(min-width: 768px) 33vw, 100vw"
            className="object-cover"
          />
        )}
        {listing.state === 'sold' && (
          <span className="absolute top-2 right-2 rounded-full bg-text text-surface text-xs font-semibold px-2 py-1">
            {t('sold')}
          </span>
        )}
      </div>
      <div className="p-4">
        <h3 className="font-semibold text-base leading-tight">{listing.title}</h3>
        <div className="mt-2 flex items-center justify-between">
          <span className="text-primary font-bold text-lg">{price}</span>
          <span className="text-xs rounded-full bg-mint-soft text-primary px-2 py-0.5">
            {cat(listing.category)}
          </span>
        </div>
        {listing.owner && (
          <p className="mt-1 text-xs text-text-muted">{listing.owner.name}</p>
        )}
      </div>
    </Link>
  );
}

function formatPrice(cents: number): string {
  const euros = cents / 100;
  return new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(euros);
}
```

- [ ] **Step 3: `FilterBar.tsx`**

```tsx
'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useTransition } from 'react';
import { useTranslations } from 'next-intl';
import { PRODUCT_CATEGORIES, SERVICE_CATEGORIES } from '@/features/listings/categories';

type Props = { activeKind?: 'product' | 'service' };

export function FilterBar({ activeKind }: Props) {
  const t = useTranslations('listings.filters');
  const tCatProd = useTranslations('categories.product');
  const tCatSvc = useTranslations('categories.service');
  const router = useRouter();
  const params = useSearchParams();
  const [, startTransition] = useTransition();

  function setParam(key: string, value: string | null) {
    const next = new URLSearchParams(params);
    if (value === null || value === '') next.delete(key);
    else next.set(key, value);
    startTransition(() => router.push(`?${next.toString()}`));
  }

  const kind = activeKind ?? (params.get('kind') as 'product' | 'service' | null) ?? null;
  const cats = kind === 'service' ? SERVICE_CATEGORIES : kind === 'product' ? PRODUCT_CATEGORIES : null;
  const tCat = kind === 'service' ? tCatSvc : tCatProd;

  return (
    <div className="flex flex-col gap-3">
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const q = new FormData(e.currentTarget).get('q')?.toString() ?? '';
          setParam('q', q);
        }}
      >
        <input
          name="q"
          defaultValue={params.get('q') ?? ''}
          placeholder={t('search')}
          className="flex-1 rounded-lg border border-text-muted/30 bg-surface px-4 py-3"
        />
        <button type="submit" className="rounded-lg bg-primary text-primary-fg px-4 py-3 font-semibold">
          🔍
        </button>
      </form>

      <div className="flex gap-2 text-sm">
        <button
          onClick={() => setParam('kind', null)}
          className={`rounded-full px-3 py-1 ${!kind ? 'bg-primary text-primary-fg' : 'bg-surface'}`}
        >
          {t('all')}
        </button>
        <button
          onClick={() => setParam('kind', 'product')}
          className={`rounded-full px-3 py-1 ${kind === 'product' ? 'bg-primary text-primary-fg' : 'bg-surface'}`}
        >
          {t('products')}
        </button>
        <button
          onClick={() => setParam('kind', 'service')}
          className={`rounded-full px-3 py-1 ${kind === 'service' ? 'bg-primary text-primary-fg' : 'bg-surface'}`}
        >
          {t('services')}
        </button>
      </div>

      {cats && (
        <div className="flex flex-wrap gap-2 text-xs">
          {cats.map((c) => (
            <button
              key={c}
              onClick={() => setParam('category', params.get('category') === c ? null : c)}
              className={`rounded-full px-3 py-1 ${
                params.get('category') === c ? 'bg-primary text-primary-fg' : 'bg-mint-soft text-primary'
              }`}
            >
              {tCat(c)}
            </button>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 text-sm">
        <select
          defaultValue={params.get('sort') ?? 'newest'}
          onChange={(e) => setParam('sort', e.target.value)}
          className="rounded-lg border border-text-muted/30 bg-surface px-3 py-2"
        >
          <option value="newest">{t('sortNewest')}</option>
          <option value="priceAsc">{t('sortPriceAsc')}</option>
          <option value="priceDesc">{t('sortPriceDesc')}</option>
        </select>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            defaultChecked={params.get('onlyFree') === '1'}
            onChange={(e) => setParam('onlyFree', e.target.checked ? '1' : null)}
          />
          {t('onlyFree')}
        </label>
        {[...params.keys()].length > 0 && (
          <button
            onClick={() => startTransition(() => router.push('?'))}
            className="text-text-muted hover:text-primary"
          >
            {t('clear')}
          </button>
        )}
      </div>
    </div>
  );
}
```

- [ ] **Step 4: `EmptyState.tsx`**

```tsx
export function EmptyState({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-text-muted/30 bg-surface p-10 text-center">
      <p className="text-text font-medium">{title}</p>
      {hint && <p className="mt-2 text-sm text-text-muted">{hint}</p>}
    </div>
  );
}
```

- [ ] **Step 5: Build verify** — `npm run build` succeeds.

- [ ] **Step 6: Commit**

```bash
git add src/components/listings src/messages/es.json
git commit -m "feat(listings): card, filter bar, empty state components + i18n"
```

---

## Task 9: Home page grid

**Files:**
- Overwrite: `src/app/page.tsx`

- [ ] **Step 1: Replace `src/app/page.tsx`**

```tsx
import { Suspense } from 'react';
import { getTranslations } from 'next-intl/server';
import { ListingCard } from '@/components/listings/ListingCard';
import { FilterBar } from '@/components/listings/FilterBar';
import { EmptyState } from '@/components/listings/EmptyState';
import { searchListings } from '@/features/listings/queries';
import { listingSearchSchema } from '@/features/listings/schema';

export const dynamic = 'force-dynamic';

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = await searchParams;
  const parsed = listingSearchSchema.safeParse(raw);
  const t = await getTranslations('listings');
  const filters = parsed.success ? parsed.data : { sort: 'newest' as const };
  const rows = await searchListings(filters);

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="mb-6 text-3xl font-bold">La Pizarrera</h1>
      <FilterBar />
      <div className="mt-6">
        {rows.length === 0 ? (
          <EmptyState
            title={filters.q ? t('emptySearch') : t('emptyHome')}
          />
        ) : (
          <Suspense>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {rows.map((l) => (
                <ListingCard key={l.id} listing={l} />
              ))}
            </div>
          </Suspense>
        )}
      </div>
    </main>
  );
}
```

- [ ] **Step 2: Build verify** — `npm run build` succeeds.

- [ ] **Step 3: Commit**

```bash
git add src/app/page.tsx
git commit -m "feat(home): listings grid with search and filters"
```

---

## Task 10: Kind-scoped pages (`/products`, `/services`)

**Files:**
- Create: `src/app/products/page.tsx`
- Create: `src/app/services/page.tsx`

- [ ] **Step 1: `src/app/products/page.tsx`**

```tsx
import { Suspense } from 'react';
import { getTranslations } from 'next-intl/server';
import { ListingCard } from '@/components/listings/ListingCard';
import { FilterBar } from '@/components/listings/FilterBar';
import { EmptyState } from '@/components/listings/EmptyState';
import { searchListings } from '@/features/listings/queries';
import { listingSearchSchema } from '@/features/listings/schema';

export const dynamic = 'force-dynamic';

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = await searchParams;
  const parsed = listingSearchSchema.safeParse({ ...raw, kind: 'product' });
  const filters = parsed.success ? parsed.data : { sort: 'newest' as const, kind: 'product' as const };
  const t = await getTranslations('listings');
  const rows = await searchListings(filters);

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <FilterBar activeKind="product" />
      <div className="mt-6">
        {rows.length === 0 ? (
          <EmptyState title={t('emptySearch')} />
        ) : (
          <Suspense>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {rows.map((l) => (
                <ListingCard key={l.id} listing={l} />
              ))}
            </div>
          </Suspense>
        )}
      </div>
    </main>
  );
}
```

- [ ] **Step 2: `src/app/services/page.tsx`** — identical except swap `product` for `service` throughout:

```tsx
import { Suspense } from 'react';
import { getTranslations } from 'next-intl/server';
import { ListingCard } from '@/components/listings/ListingCard';
import { FilterBar } from '@/components/listings/FilterBar';
import { EmptyState } from '@/components/listings/EmptyState';
import { searchListings } from '@/features/listings/queries';
import { listingSearchSchema } from '@/features/listings/schema';

export const dynamic = 'force-dynamic';

export default async function ServicesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = await searchParams;
  const parsed = listingSearchSchema.safeParse({ ...raw, kind: 'service' });
  const filters = parsed.success ? parsed.data : { sort: 'newest' as const, kind: 'service' as const };
  const t = await getTranslations('listings');
  const rows = await searchListings(filters);

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <FilterBar activeKind="service" />
      <div className="mt-6">
        {rows.length === 0 ? (
          <EmptyState title={t('emptySearch')} />
        ) : (
          <Suspense>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {rows.map((l) => (
                <ListingCard key={l.id} listing={l} />
              ))}
            </div>
          </Suspense>
        )}
      </div>
    </main>
  );
}
```

- [ ] **Step 3: Commit**

```bash
git add src/app/products src/app/services
git commit -m "feat(listings): products and services pages"
```

---

## Task 11: Photo carousel + listing detail

**Files:**
- Create: `src/components/listings/PhotoCarousel.tsx`
- Create: `src/app/listing/[id]/page.tsx`
- Modify: `src/messages/es.json` (listings.detail.* block)

- [ ] **Step 1: Extend `src/messages/es.json`** — add under `listings`:

```json
"detail": {
  "contact": "Contacto",
  "contactHint": "Contactá con el vendedor directamente por teléfono, WhatsApp o email.",
  "loginToSeeContact": "Iniciá sesión para ver la información de contacto.",
  "reportLink": "Reportar publicación",
  "free": "Gratis",
  "consult": "Consultar",
  "phone": "Teléfono",
  "email": "Correo",
  "address": "Dirección",
  "categoryLabel": "Categoría",
  "postedBy": "Publicado por",
  "postedAt": "Publicado"
}
```

- [ ] **Step 2: `PhotoCarousel.tsx`**

```tsx
'use client';

import Image from 'next/image';
import { useState } from 'react';

export function PhotoCarousel({ images, title }: { images: { path: string }[]; title: string }) {
  const [idx, setIdx] = useState(0);
  if (images.length === 0) return null;
  const current = images[idx]!;
  return (
    <div>
      <div className="relative aspect-[16/10] bg-mint-soft rounded-2xl overflow-hidden">
        <Image
          src={`/${current.path}`}
          alt={title}
          fill
          sizes="(min-width: 768px) 66vw, 100vw"
          className="object-cover"
        />
        {images.length > 1 && (
          <>
            <button
              type="button"
              onClick={() => setIdx((i) => (i - 1 + images.length) % images.length)}
              className="absolute left-2 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-surface/90 flex items-center justify-center text-xl"
              aria-label="Anterior"
            >
              ‹
            </button>
            <button
              type="button"
              onClick={() => setIdx((i) => (i + 1) % images.length)}
              className="absolute right-2 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-surface/90 flex items-center justify-center text-xl"
              aria-label="Siguiente"
            >
              ›
            </button>
          </>
        )}
      </div>
      {images.length > 1 && (
        <div className="mt-3 flex gap-2 overflow-x-auto">
          {images.map((img, i) => (
            <button
              key={img.path}
              type="button"
              onClick={() => setIdx(i)}
              className={`relative w-16 h-16 flex-shrink-0 rounded-lg overflow-hidden border-2 ${i === idx ? 'border-primary' : 'border-transparent'}`}
            >
              <Image src={`/${img.path}`} alt="" fill sizes="64px" className="object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 3: `src/app/listing/[id]/page.tsx`**

```tsx
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { auth } from '@/lib/auth';
import { getListingById } from '@/features/listings/queries';
import { PhotoCarousel } from '@/components/listings/PhotoCarousel';

export const dynamic = 'force-dynamic';

export default async function ListingDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const listing = await getListingById(id);
  if (!listing || listing.state === 'hidden') notFound();

  const session = await auth().catch(() => null);
  const isApproved = !!session?.user?.id;
  const t = await getTranslations('listings.detail');
  const tCard = await getTranslations('listings.card');
  const tCat = await getTranslations(`categories.${listing.kind}`);

  const price =
    listing.kind === 'service'
      ? t('consult')
      : listing.isFree
        ? t('free')
        : new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(
            (listing.priceCents ?? 0) / 100,
          );

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 grid gap-6 md:grid-cols-[2fr_1fr]">
      <div className="md:col-span-2">
        <PhotoCarousel images={listing.images} title={listing.title} />
      </div>
      <div>
        <h1 className="text-2xl font-bold">{listing.title}</h1>
        <div className="mt-2 flex items-center gap-3">
          <span className="text-primary font-bold text-2xl">{price}</span>
          {listing.state === 'sold' && (
            <span className="rounded-full bg-text text-surface text-xs font-semibold px-2 py-1">{tCard('sold')}</span>
          )}
        </div>
        <p className="mt-4 whitespace-pre-wrap text-text">{listing.description}</p>
        <p className="mt-4 text-sm text-text-muted">
          {t('categoryLabel')}: {tCat(listing.category)}
        </p>
      </div>
      <aside className="rounded-2xl bg-surface p-4 shadow-sm">
        <h2 className="text-sm uppercase tracking-wider text-text-muted mb-3">{t('contact')}</h2>
        {isApproved && listing.owner ? (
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
        ) : (
          <p className="text-sm text-text-muted">
            <Link href="/login" className="text-primary underline">
              {t('loginToSeeContact')}
            </Link>
          </p>
        )}
      </aside>
    </main>
  );
}
```

- [ ] **Step 4: Build verify** — `npm run build` succeeds.

- [ ] **Step 5: Commit**

```bash
git add src/components/listings/PhotoCarousel.tsx "src/app/listing/[id]" src/messages/es.json
git commit -m "feat(listings): detail page with photo carousel and gated contact"
```

---

## Task 12: Listing create server action + rate limit wire

**Files:**
- Create: `src/features/listings/actions.ts`

- [ ] **Step 1: Write `src/features/listings/actions.ts`**

```ts
'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { auth } from '@/lib/auth';
import { limiters } from '@/lib/rate-limit';
import {
  createListing,
  updateListing,
  setListingState,
  deleteListing,
} from './service';
import { createListingSchema, type CreateListingInput } from './schema';
import type { ListingState } from '@prisma/client';

async function requireApprovedUser(): Promise<string> {
  const session = await auth();
  if (!session?.user?.id) throw new Error('unauthorized');
  return session.user.id;
}

export async function createListingAction(
  input: CreateListingInput,
): Promise<{ ok: true; id: string } | { ok: false; code: 'invalid' | 'rate_limited' | 'error' }> {
  const userId = await requireApprovedUser().catch(() => null);
  if (!userId) return { ok: false, code: 'error' };

  const h = await headers();
  const ip = h.get('x-forwarded-for')?.split(',')[0]?.trim() || h.get('x-real-ip') || 'unknown';
  const gate = limiters.createListing.check(`${userId}:${ip}`);
  if (!gate.allowed) return { ok: false, code: 'rate_limited' };

  const parsed = createListingSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: 'invalid' };

  try {
    const listing = await createListing({ ownerId: userId, input: parsed.data });
    revalidatePath('/');
    revalidatePath('/products');
    revalidatePath('/services');
    return { ok: true, id: listing.id };
  } catch {
    return { ok: false, code: 'error' };
  }
}

export async function updateListingAction(
  listingId: string,
  input: CreateListingInput,
): Promise<{ ok: true } | { ok: false; code: 'invalid' | 'forbidden' | 'error' }> {
  const userId = await requireApprovedUser().catch(() => null);
  if (!userId) return { ok: false, code: 'forbidden' };

  const parsed = createListingSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: 'invalid' };
  try {
    await updateListing({ ownerId: userId, listingId, input: parsed.data });
    revalidatePath('/');
    revalidatePath(`/listing/${listingId}`);
    revalidatePath('/account');
    return { ok: true };
  } catch (e) {
    if (e instanceof Error && e.message === 'forbidden') return { ok: false, code: 'forbidden' };
    return { ok: false, code: 'error' };
  }
}

export async function setListingStateAction(listingId: string, state: ListingState) {
  const userId = await requireApprovedUser();
  await setListingState({ ownerId: userId, listingId, state });
  revalidatePath(`/listing/${listingId}`);
  revalidatePath('/account');
  revalidatePath('/');
}

export async function deleteListingAction(listingId: string) {
  const userId = await requireApprovedUser();
  await deleteListing({ ownerId: userId, listingId });
  redirect('/account');
}
```

- [ ] **Step 2: Build verify** — `npm run build` succeeds.

- [ ] **Step 3: Commit**

```bash
git add src/features/listings/actions.ts
git commit -m "feat(listings): server actions (create/update/state/delete)"
```

---

## Task 13: Multi-step new-listing form

**Files:**
- Create: `src/app/new-listing/page.tsx`
- Create: `src/app/new-listing/NewListingForm.tsx`
- Modify: `src/messages/es.json` (listings.new.* block)

- [ ] **Step 1: Extend `src/messages/es.json`** — add under `listings`:

```json
"new": {
  "title": "Publicar",
  "step": "Paso {n} de {total}",
  "kind": {
    "label": "¿Qué vas a publicar?",
    "product": "Un objeto",
    "service": "Un servicio"
  },
  "titleField": {
    "label": "Título",
    "hint": "Describilo en pocas palabras (ej: \"Bicicleta de montaña\")."
  },
  "description": {
    "label": "Descripción",
    "hint": "Contá cómo está, qué detalles tiene, por qué lo vendés o lo ofrecés."
  },
  "price": {
    "label": "Precio",
    "hintProduct": "En euros. Si querés regalarlo, marcá la opción \"Gratis\".",
    "free": "Lo regalo (gratis)"
  },
  "category": {
    "label": "Categoría",
    "hint": "Ayuda a los vecinos a encontrarlo."
  },
  "photos": {
    "label": "Fotos",
    "hintProduct": "Hasta 5 fotos. La primera es la principal.",
    "hintService": "Hasta 3 fotos. La primera es la principal.",
    "add": "Agregar fotos",
    "uploading": "Subiendo…",
    "remove": "Quitar"
  },
  "review": {
    "title": "¿Todo correcto?",
    "submit": "Publicar"
  },
  "nav": {
    "back": "Volver",
    "next": "Siguiente"
  },
  "errors": {
    "invalid": "Revisá los datos.",
    "rateLimited": "Estás publicando muy rápido. Probá en un rato.",
    "error": "Algo falló. Intentá de nuevo.",
    "uploadFailed": "No pudimos subir la foto. Intentá otra vez."
  },
  "banner": "Publicar un artículo es sencillo. Si te atascás, llamá o escribile al administrador."
}
```

- [ ] **Step 2: `src/app/new-listing/NewListingForm.tsx`**

```tsx
'use client';

import { useEffect, useReducer, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import Image from 'next/image';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import {
  PRODUCT_CATEGORIES,
  SERVICE_CATEGORIES,
  type ListingKind,
} from '@/features/listings/categories';
import { MAX_IMAGES } from '@/features/listings/constants';
import { createListingAction } from '@/features/listings/actions';

const STEPS = ['kind', 'title', 'description', 'price', 'category', 'photos', 'review'] as const;
type Step = typeof STEPS[number];

type Draft = {
  kind: ListingKind;
  title: string;
  description: string;
  priceCents: number | null;
  isFree: boolean;
  category: string;
  images: { path: string; sortOrder: number }[];
};

const INITIAL: Draft = {
  kind: 'product',
  title: '',
  description: '',
  priceCents: null,
  isFree: false,
  category: 'OTHER',
  images: [],
};

type Action =
  | { type: 'set'; patch: Partial<Draft> }
  | { type: 'addImage'; path: string }
  | { type: 'removeImage'; index: number }
  | { type: 'reset' };

function reducer(state: Draft, a: Action): Draft {
  switch (a.type) {
    case 'set':
      return { ...state, ...a.patch };
    case 'addImage':
      return {
        ...state,
        images: [...state.images, { path: a.path, sortOrder: state.images.length }],
      };
    case 'removeImage':
      return {
        ...state,
        images: state.images.filter((_, i) => i !== a.index).map((img, i) => ({ ...img, sortOrder: i })),
      };
    case 'reset':
      return INITIAL;
  }
}

const STORAGE_KEY = 'pizarrera:new-listing:draft';

export function NewListingForm() {
  const t = useTranslations('listings.new');
  const tCatProd = useTranslations('categories.product');
  const tCatSvc = useTranslations('categories.service');
  const router = useRouter();

  const [stepIndex, setStepIndex] = useState(0);
  const [draft, dispatch] = useReducer(reducer, INITIAL);
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  // Load draft from localStorage on mount.
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Draft;
        dispatch({ type: 'set', patch: parsed });
      }
    } catch {/* ignore */}
  }, []);
  // Persist on change.
  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(draft)); } catch {/* ignore */}
  }, [draft]);

  const step = STEPS[stepIndex]!;
  const maxImages = MAX_IMAGES[draft.kind];
  const tCat = draft.kind === 'service' ? tCatSvc : tCatProd;
  const cats = draft.kind === 'service' ? SERVICE_CATEGORIES : PRODUCT_CATEGORIES;

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = ''; // reset so the same file can be picked again
    if (!files.length) return;
    setUploading(true);
    setBanner(null);
    try {
      for (const f of files) {
        if (draft.images.length >= maxImages) break;
        const form = new FormData();
        form.append('file', f);
        const r = await fetch('/api/uploads', { method: 'POST', body: form });
        if (!r.ok) throw new Error('upload_failed');
        const json = (await r.json()) as { path: string };
        dispatch({ type: 'addImage', path: json.path });
      }
    } catch {
      setBanner(t('errors.uploadFailed'));
    } finally {
      setUploading(false);
    }
  }

  function next() {
    setStepIndex((i) => Math.min(i + 1, STEPS.length - 1));
  }
  function back() {
    setStepIndex((i) => Math.max(i - 1, 0));
  }

  async function submit() {
    setSubmitting(true);
    setBanner(null);
    const r = await createListingAction({
      kind: draft.kind,
      title: draft.title,
      description: draft.description,
      category: draft.category,
      images: draft.images,
      ...(draft.kind === 'product'
        ? { priceCents: draft.isFree ? null : draft.priceCents, isFree: draft.isFree }
        : { priceCents: null, isFree: false as const }),
    } as never); // discriminated union — cast validated by schema at runtime
    setSubmitting(false);
    if (r.ok) {
      try { localStorage.removeItem(STORAGE_KEY); } catch {/* ignore */}
      router.push(`/listing/${r.id}`);
    } else {
      setBanner(
        r.code === 'rate_limited'
          ? t('errors.rateLimited')
          : r.code === 'invalid'
            ? t('errors.invalid')
            : t('errors.error'),
      );
    }
  }

  return (
    <div>
      <p className="text-xs text-text-muted">{t('step', { n: stepIndex + 1, total: STEPS.length })}</p>
      <div className="h-1 bg-mint-soft mt-1 rounded-full">
        <div
          className="h-full bg-primary rounded-full"
          style={{ width: `${((stepIndex + 1) / STEPS.length) * 100}%` }}
        />
      </div>

      {banner && (
        <p className="mt-4 rounded-lg bg-red-50 text-red-800 text-sm p-3">{banner}</p>
      )}

      <div className="mt-6 min-h-[200px]">
        {step === 'kind' && (
          <div className="flex flex-col gap-4">
            <h2 className="text-xl font-bold">{t('kind.label')}</h2>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => dispatch({ type: 'set', patch: { kind: 'product', category: 'OTHER' } })}
                className={`rounded-2xl border p-6 text-left ${draft.kind === 'product' ? 'border-primary bg-mint-soft' : 'border-text-muted/30 bg-surface'}`}
              >
                <p className="font-semibold">{t('kind.product')}</p>
              </button>
              <button
                type="button"
                onClick={() => dispatch({ type: 'set', patch: { kind: 'service', category: 'OTHER', priceCents: null, isFree: false } })}
                className={`rounded-2xl border p-6 text-left ${draft.kind === 'service' ? 'border-primary bg-mint-soft' : 'border-text-muted/30 bg-surface'}`}
              >
                <p className="font-semibold">{t('kind.service')}</p>
              </button>
            </div>
          </div>
        )}

        {step === 'title' && (
          <Field id="title" label={t('titleField.label')} hint={t('titleField.hint')}>
            <Input
              id="title"
              value={draft.title}
              onChange={(e) => dispatch({ type: 'set', patch: { title: e.target.value } })}
              maxLength={120}
              autoFocus
            />
          </Field>
        )}

        {step === 'description' && (
          <Field id="description" label={t('description.label')} hint={t('description.hint')}>
            <textarea
              id="description"
              value={draft.description}
              onChange={(e) => dispatch({ type: 'set', patch: { description: e.target.value } })}
              maxLength={4000}
              rows={6}
              className="w-full rounded-lg border border-text-muted/30 bg-surface px-4 py-3 text-base"
              autoFocus
            />
          </Field>
        )}

        {step === 'price' && draft.kind === 'product' && (
          <div className="flex flex-col gap-4">
            <Field id="price" label={t('price.label')} hint={t('price.hintProduct')}>
              <div className="flex items-center gap-2">
                <span className="text-text-muted">€</span>
                <Input
                  id="price"
                  type="number"
                  min={0}
                  step={1}
                  disabled={draft.isFree}
                  value={draft.priceCents == null ? '' : String(Math.round(draft.priceCents / 100))}
                  onChange={(e) =>
                    dispatch({
                      type: 'set',
                      patch: {
                        priceCents: e.target.value === '' ? null : Math.max(0, Number(e.target.value)) * 100,
                      },
                    })
                  }
                />
              </div>
            </Field>
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={draft.isFree}
                onChange={(e) =>
                  dispatch({
                    type: 'set',
                    patch: { isFree: e.target.checked, priceCents: e.target.checked ? null : draft.priceCents },
                  })
                }
              />
              <span>{t('price.free')}</span>
            </label>
          </div>
        )}

        {step === 'price' && draft.kind === 'service' && (
          <p className="text-sm text-text-muted">{t('price.hintProduct')}</p>
        )}

        {step === 'category' && (
          <Field id="category" label={t('category.label')} hint={t('category.hint')}>
            <div className="grid grid-cols-2 gap-2">
              {cats.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => dispatch({ type: 'set', patch: { category: c } })}
                  className={`rounded-lg border px-4 py-3 text-left ${
                    draft.category === c ? 'border-primary bg-mint-soft' : 'border-text-muted/30 bg-surface'
                  }`}
                >
                  {tCat(c)}
                </button>
              ))}
            </div>
          </Field>
        )}

        {step === 'photos' && (
          <div>
            <p className="text-sm text-text-muted mb-3">
              {draft.kind === 'product' ? t('photos.hintProduct') : t('photos.hintService')}
            </p>
            <div className="grid grid-cols-3 gap-3">
              {draft.images.map((img, i) => (
                <div key={img.path} className="relative aspect-square rounded-lg overflow-hidden bg-mint-soft">
                  <Image src={`/${img.path}`} alt="" fill sizes="120px" className="object-cover" />
                  <button
                    type="button"
                    onClick={() => dispatch({ type: 'removeImage', index: i })}
                    className="absolute top-1 right-1 bg-surface/90 rounded-full px-2 py-0.5 text-xs"
                  >
                    {t('photos.remove')}
                  </button>
                </div>
              ))}
              {draft.images.length < maxImages && (
                <label className="aspect-square rounded-lg border-2 border-dashed border-text-muted/40 flex items-center justify-center cursor-pointer">
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={handleFileChange}
                    disabled={uploading}
                  />
                  <span className="text-sm text-text-muted text-center px-2">
                    {uploading ? t('photos.uploading') : t('photos.add')}
                  </span>
                </label>
              )}
            </div>
          </div>
        )}

        {step === 'review' && (
          <div className="flex flex-col gap-3">
            <h2 className="text-xl font-bold">{t('review.title')}</h2>
            <dl className="text-sm space-y-1">
              <div><dt className="inline text-text-muted">{t('titleField.label')}: </dt><dd className="inline font-medium">{draft.title}</dd></div>
              <div><dt className="inline text-text-muted">{t('category.label')}: </dt><dd className="inline font-medium">{tCat(draft.category)}</dd></div>
              {draft.kind === 'product' && (
                <div>
                  <dt className="inline text-text-muted">{t('price.label')}: </dt>
                  <dd className="inline font-medium">
                    {draft.isFree ? t('price.free') : draft.priceCents != null ? `€${Math.round(draft.priceCents / 100)}` : '—'}
                  </dd>
                </div>
              )}
              <div><dt className="inline text-text-muted">{t('photos.label')}: </dt><dd className="inline font-medium">{draft.images.length}</dd></div>
            </dl>
          </div>
        )}
      </div>

      <div className="mt-8 flex justify-between">
        <Button variant="ghost" onClick={back} disabled={stepIndex === 0}>
          {t('nav.back')}
        </Button>
        {stepIndex < STEPS.length - 1 ? (
          <Button onClick={next}>{t('nav.next')}</Button>
        ) : (
          <Button onClick={submit} disabled={submitting}>
            {t('review.submit')}
          </Button>
        )}
      </div>
    </div>
  );
}
```

- [ ] **Step 3: `src/app/new-listing/page.tsx`**

```tsx
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { auth } from '@/lib/auth';
import { NewListingForm } from './NewListingForm';

export const dynamic = 'force-dynamic';

export default async function NewListingPage() {
  const session = await auth().catch(() => null);
  if (!session?.user?.id) redirect('/login?next=/new-listing');
  const t = await getTranslations('listings.new');
  return (
    <main className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="text-2xl font-bold">{t('title')}</h1>
      <p className="mt-2 mb-6 rounded-lg bg-mint-soft p-3 text-sm text-primary">{t('banner')}</p>
      <NewListingForm />
    </main>
  );
}
```

- [ ] **Step 4: Build verify** — `npm run build` succeeds.

- [ ] **Step 5: Commit**

```bash
git add src/app/new-listing src/messages/es.json
git commit -m "feat(listings): multi-step new-listing form with draft persistence"
```

---

## Task 14: Account page — owner manages their listings

**Files:**
- Create: `src/app/account/page.tsx`
- Create: `src/app/account/EditListingForm.tsx`
- Create: `src/app/account/[id]/edit/page.tsx`
- Modify: `src/messages/es.json` (listings.account.*)

- [ ] **Step 1: Extend `src/messages/es.json`**

```json
"account": {
  "title": "Mi cuenta",
  "subtitle": "Tus publicaciones",
  "noListings": "Todavía no tenés publicaciones.",
  "newCta": "Publicar una nueva",
  "tabs": {
    "active": "Activas",
    "sold": "Vendidas",
    "hidden": "Ocultas"
  },
  "actions": {
    "edit": "Editar",
    "markSold": "Marcar vendido",
    "hide": "Ocultar",
    "unhide": "Mostrar de nuevo",
    "delete": "Eliminar",
    "confirmDeleteTitle": "¿Eliminar esta publicación?",
    "confirmDeleteBody": "Esta acción no se puede deshacer.",
    "confirmDeleteYes": "Sí, eliminar",
    "confirmDeleteNo": "Cancelar"
  },
  "edit": {
    "title": "Editar publicación",
    "save": "Guardar cambios",
    "cancel": "Cancelar"
  }
}
```

- [ ] **Step 2: `src/app/account/page.tsx`**

```tsx
import { redirect } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { getTranslations } from 'next-intl/server';
import { auth } from '@/lib/auth';
import { listOwnListings } from '@/features/listings/queries';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/listings/EmptyState';
import {
  setListingStateAction,
  deleteListingAction,
} from '@/features/listings/actions';

export const dynamic = 'force-dynamic';

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const session = await auth().catch(() => null);
  if (!session?.user?.id) redirect('/login?next=/account');
  const { tab } = await searchParams;
  const tabFilter = tab === 'sold' || tab === 'hidden' ? tab : 'active';
  const listings = await listOwnListings(session.user.id);
  const shown = listings.filter((l) => l.state === tabFilter);
  const t = await getTranslations('listings.account');

  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h1 className="text-2xl font-bold">{t('title')}</h1>
          <p className="text-sm text-text-muted">{t('subtitle')}</p>
        </div>
        <Link href="/new-listing" className="inline-flex">
          <Button>{t('newCta')}</Button>
        </Link>
      </div>

      <div className="flex gap-2 text-sm mb-4">
        {(['active', 'sold', 'hidden'] as const).map((s) => (
          <Link
            key={s}
            href={`/account?tab=${s}`}
            className={`rounded-full px-3 py-1 ${tabFilter === s ? 'bg-primary text-primary-fg' : 'bg-surface text-text'}`}
          >
            {t(`tabs.${s}`)}
          </Link>
        ))}
      </div>

      {shown.length === 0 ? (
        <EmptyState title={t('noListings')} />
      ) : (
        <ul className="flex flex-col gap-3">
          {shown.map((l) => {
            const cover = l.images[0];
            return (
              <li key={l.id} className="rounded-2xl bg-surface p-3 shadow-sm flex gap-3 items-center">
                <div className="relative w-20 h-20 rounded-lg overflow-hidden bg-mint-soft flex-shrink-0">
                  {cover && <Image src={`/${cover.path}`} alt={l.title} fill sizes="80px" className="object-cover" />}
                </div>
                <div className="flex-1 min-w-0">
                  <Link href={`/listing/${l.id}`} className="font-semibold hover:text-primary block truncate">
                    {l.title}
                  </Link>
                  <p className="text-xs text-text-muted">
                    {l.kind === 'product'
                      ? l.isFree
                        ? 'Gratis'
                        : l.priceCents != null
                          ? `€${Math.round(l.priceCents / 100)}`
                          : '—'
                      : '—'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 text-xs">
                  <Link href={`/account/${l.id}/edit`}>
                    <Button variant="secondary">{t('actions.edit')}</Button>
                  </Link>
                  {l.state === 'active' && l.kind === 'product' && (
                    <form action={async () => { 'use server'; await setListingStateAction(l.id, 'sold'); }}>
                      <Button variant="secondary" type="submit">{t('actions.markSold')}</Button>
                    </form>
                  )}
                  {l.state !== 'hidden' && (
                    <form action={async () => { 'use server'; await setListingStateAction(l.id, 'hidden'); }}>
                      <Button variant="secondary" type="submit">{t('actions.hide')}</Button>
                    </form>
                  )}
                  {l.state === 'hidden' && (
                    <form action={async () => { 'use server'; await setListingStateAction(l.id, 'active'); }}>
                      <Button variant="secondary" type="submit">{t('actions.unhide')}</Button>
                    </form>
                  )}
                  <form action={async () => { 'use server'; await deleteListingAction(l.id); }}>
                    <Button variant="danger" type="submit">{t('actions.delete')}</Button>
                  </form>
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

- [ ] **Step 3: `src/app/account/EditListingForm.tsx`**

Simple one-page version of the form (not multi-step):

```tsx
'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import {
  PRODUCT_CATEGORIES,
  SERVICE_CATEGORIES,
  type ListingKind,
} from '@/features/listings/categories';
import { MAX_IMAGES } from '@/features/listings/constants';
import { updateListingAction } from '@/features/listings/actions';

type Props = {
  listing: {
    id: string;
    kind: ListingKind;
    title: string;
    description: string;
    priceCents: number | null;
    isFree: boolean;
    category: string;
    images: { path: string; sortOrder: number }[];
  };
};

export function EditListingForm({ listing }: Props) {
  const t = useTranslations('listings.new');
  const tAcc = useTranslations('listings.account.edit');
  const tCatProd = useTranslations('categories.product');
  const tCatSvc = useTranslations('categories.service');
  const router = useRouter();

  const [title, setTitle] = useState(listing.title);
  const [description, setDescription] = useState(listing.description);
  const [priceCents, setPriceCents] = useState<number | null>(listing.priceCents);
  const [isFree, setIsFree] = useState(listing.isFree);
  const [category, setCategory] = useState(listing.category);
  const [images, setImages] = useState(listing.images);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  const maxImages = MAX_IMAGES[listing.kind];
  const cats = listing.kind === 'service' ? SERVICE_CATEGORIES : PRODUCT_CATEGORIES;
  const tCat = listing.kind === 'service' ? tCatSvc : tCatProd;

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (!files.length) return;
    setUploading(true);
    try {
      for (const f of files) {
        if (images.length >= maxImages) break;
        const form = new FormData();
        form.append('file', f);
        const r = await fetch('/api/uploads', { method: 'POST', body: form });
        if (!r.ok) throw new Error('upload_failed');
        const json = (await r.json()) as { path: string };
        setImages((prev) => [...prev, { path: json.path, sortOrder: prev.length }]);
      }
    } catch {
      setBanner(t('errors.uploadFailed'));
    } finally {
      setUploading(false);
    }
  }

  async function save() {
    setSaving(true);
    setBanner(null);
    const r = await updateListingAction(listing.id, {
      kind: listing.kind,
      title,
      description,
      category,
      images,
      ...(listing.kind === 'product'
        ? { priceCents: isFree ? null : priceCents, isFree }
        : { priceCents: null, isFree: false as const }),
    } as never);
    setSaving(false);
    if (r.ok) router.push('/account');
    else setBanner(r.code === 'invalid' ? t('errors.invalid') : t('errors.error'));
  }

  return (
    <div className="flex flex-col gap-5">
      {banner && <p className="rounded-lg bg-red-50 text-red-800 text-sm p-3">{banner}</p>}

      <Field id="title" label={t('titleField.label')} hint={t('titleField.hint')}>
        <Input id="title" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
      </Field>

      <Field id="description" label={t('description.label')} hint={t('description.hint')}>
        <textarea
          id="description"
          value={description}
          maxLength={4000}
          rows={6}
          onChange={(e) => setDescription(e.target.value)}
          className="w-full rounded-lg border border-text-muted/30 bg-surface px-4 py-3 text-base"
        />
      </Field>

      {listing.kind === 'product' && (
        <>
          <Field id="price" label={t('price.label')} hint={t('price.hintProduct')}>
            <div className="flex items-center gap-2">
              <span className="text-text-muted">€</span>
              <Input
                id="price"
                type="number"
                min={0}
                step={1}
                disabled={isFree}
                value={priceCents == null ? '' : String(Math.round(priceCents / 100))}
                onChange={(e) => setPriceCents(e.target.value === '' ? null : Math.max(0, Number(e.target.value)) * 100)}
              />
            </div>
          </Field>
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              checked={isFree}
              onChange={(e) => {
                setIsFree(e.target.checked);
                if (e.target.checked) setPriceCents(null);
              }}
            />
            <span>{t('price.free')}</span>
          </label>
        </>
      )}

      <Field id="category" label={t('category.label')} hint={t('category.hint')}>
        <div className="grid grid-cols-2 gap-2">
          {cats.map((c) => (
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

      <Field id="photos" label={t('photos.label')} hint={listing.kind === 'product' ? t('photos.hintProduct') : t('photos.hintService')}>
        <div className="grid grid-cols-3 gap-3">
          {images.map((img, i) => (
            <div key={img.path} className="relative aspect-square rounded-lg overflow-hidden bg-mint-soft">
              <Image src={`/${img.path}`} alt="" fill sizes="120px" className="object-cover" />
              <button
                type="button"
                onClick={() =>
                  setImages((prev) => prev.filter((_, idx) => idx !== i).map((img, idx) => ({ ...img, sortOrder: idx })))
                }
                className="absolute top-1 right-1 bg-surface/90 rounded-full px-2 py-0.5 text-xs"
              >
                {t('photos.remove')}
              </button>
            </div>
          ))}
          {images.length < maxImages && (
            <label className="aspect-square rounded-lg border-2 border-dashed border-text-muted/40 flex items-center justify-center cursor-pointer">
              <input type="file" accept="image/*" multiple className="hidden" onChange={handleFileChange} disabled={uploading} />
              <span className="text-sm text-text-muted text-center px-2">
                {uploading ? t('photos.uploading') : t('photos.add')}
              </span>
            </label>
          )}
        </div>
      </Field>

      <div className="flex justify-end gap-3">
        <Button variant="ghost" onClick={() => router.push('/account')}>
          {tAcc('cancel')}
        </Button>
        <Button onClick={save} disabled={saving}>
          {tAcc('save')}
        </Button>
      </div>
    </div>
  );
}
```

- [ ] **Step 4: `src/app/account/[id]/edit/page.tsx`**

```tsx
import { notFound, redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { auth } from '@/lib/auth';
import { getListingById } from '@/features/listings/queries';
import { EditListingForm } from '../../EditListingForm';

export const dynamic = 'force-dynamic';

export default async function EditListingPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await auth().catch(() => null);
  if (!session?.user?.id) redirect('/login?next=/account');
  const { id } = await params;
  const listing = await getListingById(id);
  if (!listing || listing.source !== 'member' || listing.ownerId !== session.user.id) notFound();
  const t = await getTranslations('listings.account.edit');
  return (
    <main className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="text-2xl font-bold mb-6">{t('title')}</h1>
      <EditListingForm listing={{
        id: listing.id,
        kind: listing.kind,
        title: listing.title,
        description: listing.description,
        priceCents: listing.priceCents,
        isFree: listing.isFree,
        category: listing.category,
        images: listing.images.map((i) => ({ path: i.path, sortOrder: i.sortOrder })),
      }} />
    </main>
  );
}
```

- [ ] **Step 5: Build verify** — `npm run build` succeeds.

- [ ] **Step 6: Commit**

```bash
git add src/app/account src/messages/es.json
git commit -m "feat(account): owner page + edit form with state controls"
```

---

## Task 15: Update Header nav with "Publicar"

**Files:**
- Modify: `src/components/layout/Header.tsx`
- Modify: `src/messages/es.json` (nav.publish)

- [ ] **Step 1: Extend `nav` block in `src/messages/es.json`**

Add a `publish` key:

```json
"nav": {
  "home": "Inicio",
  "login": "Iniciar sesión",
  "signup": "Crear cuenta",
  "logout": "Cerrar sesión",
  "admin": "Administración",
  "account": "Mi cuenta",
  "publish": "Publicar"
}
```

- [ ] **Step 2: Modify `src/components/layout/Header.tsx`** — inside the `{user ? (` block, add a Publicar link BEFORE the "Mi cuenta" link:

Replace:

```tsx
          {user ? (
            <>
              <Link href="/account">{t('account')}</Link>
              {user.isAdmin && <Link href="/admin">{t('admin')}</Link>}
```

With:

```tsx
          {user ? (
            <>
              <Link
                href="/new-listing"
                className="rounded-lg bg-primary px-3 py-1.5 text-primary-fg font-semibold"
              >
                {t('publish')}
              </Link>
              <Link href="/account">{t('account')}</Link>
              {user.isAdmin && <Link href="/admin">{t('admin')}</Link>}
```

- [ ] **Step 3: Build verify** — `npm run build` succeeds.

- [ ] **Step 4: Commit**

```bash
git add src/components/layout/Header.tsx src/messages/es.json
git commit -m "feat(nav): prominent Publicar CTA for logged-in users"
```

---

## Task 16: E2E smoke — full listing flow

**Files:**
- Create: `tests/e2e/listing-flow.spec.ts`

- [ ] **Step 1: Write the spec**

```ts
import { test, expect } from '@playwright/test';
import { execSync } from 'node:child_process';

// Bootstraps an approved user directly via the DB so the test doesn't depend on email delivery.
function seedApprovedUser(email: string, password: string) {
  const script = `
    const { PrismaClient } = require('@prisma/client');
    const bcrypt = require('bcryptjs');
    const prisma = new PrismaClient();
    (async () => {
      const hash = await bcrypt.hash('${password}', 12);
      await prisma.user.upsert({
        where: { email: '${email}' },
        update: { passwordHash: hash, status: 'approved', isAdmin: false },
        create: { email: '${email}', passwordHash: hash, name: 'Seeded', phone: '000', status: 'approved' },
      });
      await prisma.$disconnect();
    })();
  `;
  execSync(`node -e "${script.replace(/"/g, '\\"')}"`, { stdio: 'inherit' });
}

test.describe('listing flow', () => {
  test.beforeAll(() => {
    seedApprovedUser('e2e.user@example.com', 'passw0rd-e2e');
  });

  test('logged-in user creates a listing and sees it on the home page', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/correo/i).fill('e2e.user@example.com');
    await page.getByLabel(/contraseña/i).fill('passw0rd-e2e');
    await page.getByRole('button', { name: /entrar/i }).click();
    await expect(page).toHaveURL('/');

    await page.getByRole('link', { name: /publicar/i }).first().click();
    await expect(page).toHaveURL(/\/new-listing/);

    // Step 1: kind (pre-selected product) — click Next
    await page.getByRole('button', { name: /siguiente/i }).click();
    // Step 2: title
    await page.getByLabel(/título/i).fill('Bicicleta de prueba');
    await page.getByRole('button', { name: /siguiente/i }).click();
    // Step 3: description
    await page.locator('textarea#description').fill('Una descripción larga de la bicicleta de prueba.');
    await page.getByRole('button', { name: /siguiente/i }).click();
    // Step 4: price — mark as free
    await page.getByRole('checkbox', { name: /regalo/i }).check();
    await page.getByRole('button', { name: /siguiente/i }).click();
    // Step 5: category — click TOOLS
    await page.getByRole('button', { name: /herramientas/i }).click();
    await page.getByRole('button', { name: /siguiente/i }).click();
    // Step 6: photos — upload the pixel fixture
    await page.setInputFiles('input[type=file]', 'tests/fixtures/pixel.png');
    await expect(page.getByText(/subiendo/i)).toHaveCount(0, { timeout: 10_000 });
    await page.getByRole('button', { name: /siguiente/i }).click();
    // Step 7: review → publish
    await page.getByRole('button', { name: /publicar/i }).click();

    await expect(page).toHaveURL(/\/listing\/[\w-]+$/);
    await expect(page.getByRole('heading', { name: /Bicicleta de prueba/i })).toBeVisible();

    await page.goto('/');
    await expect(page.getByText('Bicicleta de prueba')).toBeVisible();
  });
});
```

- [ ] **Step 2: Run**

```bash
docker compose up -d db
npm run test:e2e
```

Expected: 2 tests pass (the prior `smoke.spec.ts` + this new one).

- [ ] **Step 3: Commit**

```bash
git add tests/e2e/listing-flow.spec.ts
git commit -m "test(e2e): full login → create listing → visible on home"
```

---

## Task 17: README touch-up

**Files:**
- Modify: `README.md`

- [ ] **Step 1: Replace the "Sign in as…" line and its surrounding note** with:

```markdown
Sign in as `admin@local.dev` / `changeme12`. From `/admin/users` you can approve new signups. Approved users can click **Publicar** in the header to create a listing.
```

Add a new subsection under **Local development** called **Storage** with:

```markdown
### Storage

Uploaded images are written to `./storage/uploads/YYYY/MM/<uuid>.webp` and served back via the `/uploads/...` route. In Docker this directory is bind-mounted to the `uploads` named volume so images survive container rebuilds. Back up the `uploads` volume alongside `postgres-data`.
```

- [ ] **Step 2: Commit**

```bash
git add README.md
git commit -m "docs(readme): point to Publicar flow and document storage volume"
```

---

## Done

After all 17 tasks:

- Logged-in approved users can publish products (price or free) and member services.
- Anyone can browse the home grid, products tab, services tab.
- The listing detail gates contact info behind login.
- Owners manage lifecycle from `/account`: mark sold / hide / unhide / edit / delete.
- Image pipeline stores WebP on disk, sharp strips EXIF and caps dimensions.
- Rate-limit covers create-listing and upload.
- Full test suite: 16 prior + new unit/integration for listings + 2 E2E.

## Plan 3 preview

- External service listings (admin-created via the same engine).
- Provider suggestion form + admin queue.
- Report a listing + admin reports queue.
- Admin audit log UI.
- Password reset flow.
- Account self-edit / self-delete.
