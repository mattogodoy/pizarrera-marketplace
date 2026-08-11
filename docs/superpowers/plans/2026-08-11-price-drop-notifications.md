# Price-Drop Email Notifications Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Email every approved, opted-in neighbour when the price of a product listing drops.

**Architecture:** All new logic lives in `src/features/listings/notifications.ts`, alongside the existing new-listing fan-out. The two edit actions (owner and admin) read a small price snapshot *before* updating, then fire-and-forget a notifier that re-reads the listing, applies a pure decision function, and sends one BCC'd email. No service signatures change, no schema migration.

**Tech Stack:** Next.js 16 (App Router, server actions), Prisma 5 + Postgres, nodemailer, Vitest (unit + testcontainers integration), TypeScript.

**Spec:** `docs/superpowers/specs/2026-08-11-price-drop-notifications-design.md`

## Global Constraints

- **Language:** all user-facing copy is Castilian Spanish, tú-form, plainspoken. No emoji, no marketing voice. Audit every string against "would a neighbour actually say this?" (see `.impeccable.md`).
- **Preference reused:** recipients are filtered on the existing `notifyOnNewListing` column. **Do not** add a new column or migration.
- **Trigger:** price *drops* only. Increases and no-change never send.
- **No rate limiting:** one email per drop, no cooldown, no new state.
- **Email privacy:** recipients always go in `bcc`, never `to` — `sendEmail` already mirrors `SMTP_FROM` into `to`.
- **Fire-and-forget:** notification calls in actions use `void … .catch(() => {})` so a slow or broken SMTP never blocks or fails a listing save.
- **HTML escaping:** every user-supplied value interpolated into an email `html` body goes through the existing `escapeHtml` in `src/lib/email-templates.ts`.
- **Muted footer colour:** `#5a6b62` at `12px`, matching `newListingEmail`.

**Deviation from the spec, applied deliberately:** the spec put the integration
test inside `tests/integration/listing-crud.test.ts`. This plan puts it in a new
file `tests/integration/listing-notifications.test.ts` instead, because the test
needs a module-level `vi.mock('@/lib/email')` that would otherwise apply to every
unrelated CRUD test in that file. Coverage is identical.

---

### Task 1: Shared euro price formatter

Two components build their own `Intl.NumberFormat` today and the email template
needs a third. Extract one helper first so the rest of the plan can use it.

**Files:**
- Create: `src/lib/format.ts`
- Create: `tests/unit/format.test.ts`
- Modify: `src/app/account/page.tsx` (drop the local `priceFormatter`, lines ~28-32 and ~88)
- Modify: `src/app/listing/[id]/page.tsx` (drop the inline formatter, lines ~42-50)

**Interfaces:**
- Consumes: nothing.
- Produces: `formatPriceEur(cents: number): string` from `@/lib/format`. Returns whole euros in `es-ES` locale, e.g. `12000` → `"12.000 €"`. Note the separator before `€` is a **non-breaking space** (U+00A0), so never assert on a literal `" €"` in tests.

- [ ] **Step 1: Write the failing test**

Create `tests/unit/format.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { formatPriceEur } from '@/lib/format';

describe('formatPriceEur', () => {
  it('renders whole euros with a euro sign', () => {
    const out = formatPriceEur(12000);
    expect(out).toMatch(/120/);
    expect(out).toMatch(/€/);
  });

  it('rounds away the decimals so prices read cleanly', () => {
    expect(formatPriceEur(12050)).toMatch(/121|120/);
    expect(formatPriceEur(12050)).not.toMatch(/[.,]\d\d\s*€/);
  });

  it('renders zero', () => {
    expect(formatPriceEur(0)).toMatch(/0/);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run --project unit tests/unit/format.test.ts`
Expected: FAIL — cannot resolve `@/lib/format`.

- [ ] **Step 3: Write minimal implementation**

Create `src/lib/format.ts`:

```ts
// Single source of truth for how prices render — in pages and in email alike.
// Whole euros only: the tablón deals in round numbers, and decimals are just
// noise for someone reading on a phone at arm's length.
const eurFormatter = new Intl.NumberFormat('es-ES', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
});

export function formatPriceEur(cents: number): string {
  return eurFormatter.format(cents / 100);
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run --project unit tests/unit/format.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Replace the formatter in `src/app/account/page.tsx`**

Add the import alongside the other `@/lib` imports at the top of the file:

```ts
import { formatPriceEur } from '@/lib/format';
```

Delete this block (around lines 28-32):

```ts
  const priceFormatter = new Intl.NumberFormat('es-ES', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
  });
```

Change the call site (around line 88) from:

```tsx
                          ? priceFormatter.format(l.priceCents / 100)
```

to:

```tsx
                          ? formatPriceEur(l.priceCents)
```

- [ ] **Step 6: Replace the formatter in `src/app/listing/[id]/page.tsx`**

Add the import alongside the other `@/lib` imports at the top of the file:

```ts
import { formatPriceEur } from '@/lib/format';
```

Change the `price` block (around lines 42-50) from:

```tsx
  const price =
    listing.kind === 'service'
      ? t('consult')
      : listing.isFree
        ? t('free')
        : new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(
            (listing.priceCents ?? 0) / 100,
          );
```

to:

```tsx
  const price =
    listing.kind === 'service'
      ? t('consult')
      : listing.isFree
        ? t('free')
        : formatPriceEur(listing.priceCents ?? 0);
```

- [ ] **Step 7: Verify nothing broke**

Run: `npx tsc --noEmit`
Expected: no errors.

Run: `npx vitest run --project unit`
Expected: all unit tests PASS.

- [ ] **Step 8: Commit**

```bash
git add src/lib/format.ts tests/unit/format.test.ts src/app/account/page.tsx "src/app/listing/[id]/page.tsx"
git commit -m "refactor(ui): extract shared formatPriceEur helper"
```

---

### Task 2: `priceDropEmail` template

**Files:**
- Modify: `src/lib/email-templates.ts` (add one exported function + one import)
- Modify: `tests/unit/email-templates.test.ts` (append a `describe` block)

**Interfaces:**
- Consumes: `formatPriceEur(cents: number): string` from `@/lib/format` (Task 1). `escapeHtml` and the local `Tpl` type, both already in `email-templates.ts`.
- Produces: `priceDropEmail(args: { listingTitle: string; listingUrl: string; oldPriceCents: number; newPriceCents: number }): Tpl` — `Tpl` is `{ subject: string; html: string; text: string }`. `newPriceCents === 0` means the item is now given away.

- [ ] **Step 1: Write the failing test**

Append to `tests/unit/email-templates.test.ts`:

```ts
describe('priceDropEmail', () => {
  const base = {
    listingTitle: 'Bicicleta de paseo',
    listingUrl: 'https://app.local/listing/abc',
    oldPriceCents: 10000,
    newPriceCents: 8000,
  };

  it('names the listing in the subject', () => {
    const { subject } = priceDropEmail(base);
    expect(subject).toMatch(/bajada de precio/i);
    expect(subject).toContain('Bicicleta de paseo');
  });

  it('states both the old and the new price', () => {
    const { text, html } = priceDropEmail(base);
    expect(text).toMatch(/100/);
    expect(text).toMatch(/80/);
    expect(html).toMatch(/100/);
    expect(html).toMatch(/80/);
  });

  it('says "gratis" instead of 0 € when the item is given away', () => {
    const { text, html } = priceDropEmail({ ...base, newPriceCents: 0 });
    expect(text).toMatch(/gratis/);
    expect(text).toMatch(/se regala/);
    expect(html).toMatch(/gratis/);
    // Not "de 100 € a 0 €" — a neighbour says "gratis".
    expect(text).toMatch(/a gratis/);
    expect(text).not.toMatch(/a 0\s*€/);
  });

  it('links to the listing and mentions how to turn the alerts off', () => {
    const { html, text } = priceDropEmail(base);
    expect(html).toContain('https://app.local/listing/abc');
    expect(text).toContain('https://app.local/listing/abc');
    expect(text).toMatch(/desactivar estos avisos/);
  });

  it('escapes HTML in the title', () => {
    const { html, text } = priceDropEmail({ ...base, listingTitle: 'Silla <b>&</b>' });
    expect(html).toContain('&lt;b&gt;&amp;&lt;/b&gt;');
    expect(html).not.toContain('<b>&</b>');
    expect(text).toContain('Silla <b>&</b>');
  });
});
```

Also extend the existing import at the top of that file to include the new
template:

```ts
import {
  signupAcknowledgementEmail,
  newSignupAdminEmail,
  passwordResetEmail,
  priceDropEmail,
} from '@/lib/email-templates';
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run --project unit tests/unit/email-templates.test.ts`
Expected: FAIL — `priceDropEmail is not a function` (or a TS resolution error).

- [ ] **Step 3: Write minimal implementation**

At the top of `src/lib/email-templates.ts`, above the `type Tpl` line, add:

```ts
import { formatPriceEur } from './format';
```

Then add this function after `newListingEmail` (before `passwordResetEmail`):

```ts
export function priceDropEmail(args: {
  listingTitle: string;
  listingUrl: string;
  oldPriceCents: number;
  newPriceCents: number; // 0 means the neighbour is now giving it away
}): Tpl {
  const subject = `Bajada de precio: ${args.listingTitle}`;
  const from = formatPriceEur(args.oldPriceCents);
  const to = args.newPriceCents === 0 ? 'gratis' : formatPriceEur(args.newPriceCents);
  const gift = args.newPriceCents === 0 ? ' Ahora se regala.' : '';
  const text = `${args.listingTitle} ha bajado de precio: de ${from} a ${to}.${gift}\n\nMíralo aquí: ${args.listingUrl}\n\nPuedes desactivar estos avisos desde tu perfil.`;
  const html = `<p><strong>${escapeHtml(args.listingTitle)}</strong> ha bajado de precio: de ${escapeHtml(from)} a ${escapeHtml(to)}.${gift}</p><p><a href="${escapeHtml(args.listingUrl)}">Ver la publicación</a></p><p style="color:#5a6b62;font-size:12px">Puedes desactivar estos avisos desde tu perfil.</p>`;
  return { subject, text, html };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run --project unit tests/unit/email-templates.test.ts`
Expected: PASS — all `priceDropEmail` tests green, existing template tests still green.

- [ ] **Step 5: Commit**

```bash
git add src/lib/email-templates.ts tests/unit/email-templates.test.ts
git commit -m "feat(email): add priceDropEmail template"
```

---

### Task 3: `shouldNotifyPriceDrop` decision function

The whole "when do we email?" rule, as a pure function with no database access,
so every row of the spec's case table is directly testable.

**Note on the "sin precio" rows:** `createListingSchema` (`src/features/listings/schema.ts:57-70`)
already rejects a product with `isFree: false` and `priceCents: null`, so that
state is unreachable through both edit forms. The `priceCents` column is
nullable regardless (services use it, and older rows may differ), so the null
guard stays as a defensive check — just don't expect it to fire in production.

**Files:**
- Modify: `src/features/listings/notifications.ts` (add types + two exported pure functions)
- Create: `tests/unit/price-drop.test.ts`

**Interfaces:**
- Consumes: `ListingState` type from `@prisma/client` (values: `'active' | 'sold' | 'hidden'`).
- Produces, all exported from `@/features/listings/notifications`:
  - `type PriceSnapshot = { priceCents: number | null; isFree: boolean }`
  - `type PriceSnapshotAfter = PriceSnapshot & { kind: 'product' | 'service'; state: ListingState }`
  - `effectivePriceCents(snap: PriceSnapshot): number | null`
  - `shouldNotifyPriceDrop(before: PriceSnapshot, after: PriceSnapshotAfter): boolean`

- [ ] **Step 1: Write the failing test**

Create `tests/unit/price-drop.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import {
  effectivePriceCents,
  shouldNotifyPriceDrop,
} from '@/features/listings/notifications';

const priced = (cents: number) => ({ priceCents: cents, isFree: false });
const free = { priceCents: null, isFree: true };
const noPrice = { priceCents: null, isFree: false };
const asActiveProduct = <T extends object>(snap: T) =>
  ({ ...snap, kind: 'product' as const, state: 'active' as const });

describe('effectivePriceCents', () => {
  it('treats a free listing as zero', () => {
    expect(effectivePriceCents(free)).toBe(0);
  });

  it('returns the price in cents when one is set', () => {
    expect(effectivePriceCents(priced(8000))).toBe(8000);
  });

  it('returns null when there is no comparable price', () => {
    expect(effectivePriceCents(noPrice)).toBeNull();
  });
});

describe('shouldNotifyPriceDrop', () => {
  it('notifies on a straight price drop', () => {
    expect(shouldNotifyPriceDrop(priced(10000), asActiveProduct(priced(8000)))).toBe(true);
  });

  it('notifies when a priced product becomes free', () => {
    expect(shouldNotifyPriceDrop(priced(10000), asActiveProduct(free))).toBe(true);
  });

  it('stays quiet on a price increase', () => {
    expect(shouldNotifyPriceDrop(priced(8000), asActiveProduct(priced(10000)))).toBe(false);
  });

  it('stays quiet when the price does not change', () => {
    expect(shouldNotifyPriceDrop(priced(10000), asActiveProduct(priced(10000)))).toBe(false);
  });

  it('stays quiet when a free listing gains a price', () => {
    expect(shouldNotifyPriceDrop(free, asActiveProduct(priced(10000)))).toBe(false);
  });

  it('stays quiet when a free listing stays free', () => {
    expect(shouldNotifyPriceDrop(free, asActiveProduct(free))).toBe(false);
  });

  it('stays quiet when there was no price to compare against', () => {
    expect(shouldNotifyPriceDrop(noPrice, asActiveProduct(priced(8000)))).toBe(false);
  });

  it('stays quiet when the price is removed', () => {
    expect(shouldNotifyPriceDrop(priced(10000), asActiveProduct(noPrice))).toBe(false);
  });

  it('stays quiet when the listing became a service', () => {
    expect(
      shouldNotifyPriceDrop(priced(10000), { ...noPrice, kind: 'service', state: 'active' }),
    ).toBe(false);
  });

  it('stays quiet when the listing is no longer on show', () => {
    expect(
      shouldNotifyPriceDrop(priced(10000), { ...priced(8000), kind: 'product', state: 'hidden' }),
    ).toBe(false);
    expect(
      shouldNotifyPriceDrop(priced(10000), { ...priced(8000), kind: 'product', state: 'sold' }),
    ).toBe(false);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run --project unit tests/unit/price-drop.test.ts`
Expected: FAIL — `effectivePriceCents` / `shouldNotifyPriceDrop` are not exported.

- [ ] **Step 3: Write minimal implementation**

In `src/features/listings/notifications.ts`, add the `ListingState` type import
at the top (keep the existing imports):

```ts
import type { ListingState } from '@prisma/client';
```

Then append to the file:

```ts
export type PriceSnapshot = { priceCents: number | null; isFree: boolean };
export type PriceSnapshotAfter = PriceSnapshot & {
  kind: 'product' | 'service';
  state: ListingState;
};

// A listing's price as a single comparable number. "Gratis" is a real price of
// zero; a product with no price set has nothing to compare against, so it is
// null rather than 0 — we can't tell a neighbour "de Y € a Z €" without both.
export function effectivePriceCents(snap: PriceSnapshot): number | null {
  if (snap.isFree) return 0;
  return snap.priceCents;
}

// Only drops are worth an email. A price going up isn't news a neighbour
// welcomes, and anything that isn't a visible product has no price to announce.
export function shouldNotifyPriceDrop(
  before: PriceSnapshot,
  after: PriceSnapshotAfter,
): boolean {
  if (after.kind !== 'product') return false;
  if (after.state !== 'active') return false;
  const from = effectivePriceCents(before);
  const to = effectivePriceCents(after);
  if (from === null || to === null) return false;
  return to < from;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run --project unit tests/unit/price-drop.test.ts`
Expected: PASS (13 tests).

- [ ] **Step 5: Commit**

```bash
git add src/features/listings/notifications.ts tests/unit/price-drop.test.ts
git commit -m "feat(notifications): add price-drop decision rules"
```

---

### Task 4: Snapshot read and fan-out

**Files:**
- Modify: `src/features/listings/notifications.ts` (add two exported async functions)
- Create: `tests/integration/listing-notifications.test.ts`

**Interfaces:**
- Consumes: `PriceSnapshot`, `PriceSnapshotAfter`, `effectivePriceCents`, `shouldNotifyPriceDrop` (Task 3). `priceDropEmail` (Task 2). Existing `prisma`, `env`, `sendEmail` imports already at the top of `notifications.ts`.
- Produces, exported from `@/features/listings/notifications`:
  - `readPriceSnapshot(listingId: string): Promise<PriceSnapshot | null>` — `null` when the listing does not exist.
  - `notifySubscribersOfPriceDrop(args: { listingId: string; before: PriceSnapshot }): Promise<void>` — resolves silently when nothing should be sent.

- [ ] **Step 1: Write the failing test**

Create `tests/integration/listing-notifications.test.ts`:

```ts
import { describe, it, expect, beforeEach, vi } from 'vitest';

// Hoisted above the imports below by Vitest — the notifier must never reach a
// real SMTP transport in tests.
vi.mock('@/lib/email', () => ({ sendEmail: vi.fn(async () => {}) }));

import { prisma } from '@/lib/db';
import { sendEmail } from '@/lib/email';
import { createListing, updateListing } from '@/features/listings/service';
import {
  readPriceSnapshot,
  notifySubscribersOfPriceDrop,
} from '@/features/listings/notifications';
import type { UserStatus } from '@prisma/client';

const sendEmailMock = vi.mocked(sendEmail);

async function makeUser(opts: { status?: UserStatus; notify?: boolean } = {}) {
  return prisma.user.create({
    data: {
      email: `u+${Math.random()}@a.a`,
      passwordHash: 'x',
      name: 'U',
      phone: '1',
      status: opts.status ?? 'approved',
      notifyOnNewListing: opts.notify ?? true,
    },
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

// Mirrors what the actions do: snapshot, update, then notify.
async function dropPriceTo(ownerId: string, listingId: string, priceCents: number | null, isFree = false) {
  const before = await readPriceSnapshot(listingId);
  await updateListing({
    ownerId,
    listingId,
    input: { ...baseProduct, priceCents, isFree },
  });
  if (before) await notifySubscribersOfPriceDrop({ listingId, before });
}

function bccList(): string[] {
  const arg = sendEmailMock.mock.calls[0]![0]!;
  const bcc = arg.bcc!;
  return Array.isArray(bcc) ? bcc : [bcc];
}

describe('price-drop notifications', () => {
  beforeEach(async () => {
    sendEmailMock.mockClear();
    await prisma.listingImage.deleteMany();
    await prisma.listing.deleteMany();
    await prisma.adminAction.deleteMany();
    await prisma.user.deleteMany();
  });

  it('bccs approved, opted-in neighbours and excludes the owner', async () => {
    const owner = await makeUser();
    const neighbour = await makeUser();
    const optedOut = await makeUser({ notify: false });
    const pending = await makeUser({ status: 'pending' });
    const rejected = await makeUser({ status: 'rejected' });

    const listing = await createListing({ ownerId: owner.id, input: baseProduct });
    await dropPriceTo(owner.id, listing.id, 8000);

    expect(sendEmailMock).toHaveBeenCalledTimes(1);
    const bcc = bccList();
    expect(bcc).toContain(neighbour.email);
    expect(bcc).not.toContain(owner.email);
    expect(bcc).not.toContain(optedOut.email);
    expect(bcc).not.toContain(pending.email);
    expect(bcc).not.toContain(rejected.email);
  });

  it('states the old and the new price in the email', async () => {
    const owner = await makeUser();
    await makeUser();
    const listing = await createListing({ ownerId: owner.id, input: baseProduct });
    await dropPriceTo(owner.id, listing.id, 8000);

    const arg = sendEmailMock.mock.calls[0]![0]!;
    expect(arg.subject).toContain('Bicicleta');
    expect(arg.text).toMatch(/120/);
    expect(arg.text).toMatch(/80/);
    expect(arg.text).toContain(`/listing/${listing.id}`);
  });

  it('notifies when the product becomes free', async () => {
    const owner = await makeUser();
    await makeUser();
    const listing = await createListing({ ownerId: owner.id, input: baseProduct });
    await dropPriceTo(owner.id, listing.id, null, true);

    expect(sendEmailMock).toHaveBeenCalledTimes(1);
    expect(sendEmailMock.mock.calls[0]![0]!.text).toMatch(/gratis/);
  });

  it('stays quiet on a price increase', async () => {
    const owner = await makeUser();
    await makeUser();
    const listing = await createListing({ ownerId: owner.id, input: baseProduct });
    await dropPriceTo(owner.id, listing.id, 15000);

    expect(sendEmailMock).not.toHaveBeenCalled();
  });

  it('stays quiet when there is nobody left to tell', async () => {
    const owner = await makeUser();
    const listing = await createListing({ ownerId: owner.id, input: baseProduct });
    await dropPriceTo(owner.id, listing.id, 8000);

    expect(sendEmailMock).not.toHaveBeenCalled();
  });

  it('returns null for a listing that does not exist', async () => {
    expect(await readPriceSnapshot('11111111-1111-1111-1111-111111111111')).toBeNull();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run --project integration tests/integration/listing-notifications.test.ts`
Expected: FAIL — `readPriceSnapshot` / `notifySubscribersOfPriceDrop` are not exported.

Note: the integration project boots a Postgres testcontainer via
`tests/global-setup.ts`, so first run takes ~30s and Docker must be running.

- [ ] **Step 3: Write minimal implementation**

Append to `src/features/listings/notifications.ts`, and add `priceDropEmail` to
the existing import from `@/lib/email-templates`:

```ts
import { newListingEmail, priceDropEmail } from '@/lib/email-templates';
```

```ts
// Read the listing's price *before* an update lands, so the caller can hand it
// back to notifySubscribersOfPriceDrop afterwards for comparison.
export async function readPriceSnapshot(listingId: string): Promise<PriceSnapshot | null> {
  return prisma.listing.findUnique({
    where: { id: listingId },
    select: { priceCents: true, isFree: true },
  });
}

// Fans out a "price dropped" notification to the same audience as the new-listing
// alert: approved neighbours who haven't opted out, minus the owner, on BCC.
//
// Fire-and-forget: callers run this without awaiting and `.catch` to swallow
// transport errors so a flaky SMTP doesn't break the edit flow.
export async function notifySubscribersOfPriceDrop(args: {
  listingId: string;
  before: PriceSnapshot;
}): Promise<void> {
  const after = await prisma.listing.findUnique({
    where: { id: args.listingId },
    select: {
      title: true,
      priceCents: true,
      isFree: true,
      kind: true,
      state: true,
      ownerId: true,
    },
  });
  if (!after) return;
  if (!shouldNotifyPriceDrop(args.before, after)) return;

  const oldPriceCents = effectivePriceCents(args.before);
  const newPriceCents = effectivePriceCents(after);
  // shouldNotifyPriceDrop already rules both nulls out; this narrows the types.
  if (oldPriceCents === null || newPriceCents === null) return;

  const subscribers = await prisma.user.findMany({
    where: {
      status: 'approved',
      notifyOnNewListing: true,
      ...(after.ownerId ? { id: { not: after.ownerId } } : {}),
    },
    select: { email: true },
  });
  if (subscribers.length === 0) return;

  const tpl = priceDropEmail({
    listingTitle: after.title,
    listingUrl: `${env.APP_URL}/listing/${args.listingId}`,
    oldPriceCents,
    newPriceCents,
  });

  await sendEmail({
    bcc: subscribers.map((s) => s.email),
    ...tpl,
  });
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run --project integration tests/integration/listing-notifications.test.ts`
Expected: PASS (6 tests).

- [ ] **Step 5: Commit**

```bash
git add src/features/listings/notifications.ts tests/integration/listing-notifications.test.ts
git commit -m "feat(notifications): email neighbours when a product price drops"
```

---

### Task 5: Wire the notifier into both edit actions

**Files:**
- Modify: `src/features/listings/actions.ts` (`updateListingAction`, from line 60)
- Modify: `src/features/admin/listings/actions.ts` (`adminUpdateListingAction`, from line 33)

**Interfaces:**
- Consumes: `readPriceSnapshot` and `notifySubscribersOfPriceDrop` (Task 4).
- Produces: nothing new. Both action signatures and return shapes stay exactly as they are.

- [ ] **Step 1: Wire `updateListingAction`**

In `src/features/listings/actions.ts`, extend the existing notifications import:

```ts
import {
  notifySubscribersOfNewListing,
  notifySubscribersOfPriceDrop,
  readPriceSnapshot,
} from './notifications';
```

Replace the body of the `try` block in `updateListingAction`:

```ts
  try {
    await updateListing({ ownerId: userId, listingId, input: parsed.data });
    revalidateListingPages(listingId);
    return { ok: true };
  } catch (e) {
```

with:

```ts
  const before = await readPriceSnapshot(listingId);
  try {
    await updateListing({ ownerId: userId, listingId, input: parsed.data });
    revalidateListingPages(listingId);
    // Fire-and-forget — flaky SMTP shouldn't block the edit flow.
    if (before) {
      void notifySubscribersOfPriceDrop({ listingId, before }).catch(() => {/* transport errors swallowed */});
    }
    return { ok: true };
  } catch (e) {
```

The snapshot read sits *outside* the `try` deliberately: it must happen before
the update, and it is a plain read that can't fail the way the write can.

- [ ] **Step 2: Wire `adminUpdateListingAction`**

In `src/features/admin/listings/actions.ts`, add the import:

```ts
import {
  notifySubscribersOfPriceDrop,
  readPriceSnapshot,
} from '@/features/listings/notifications';
```

Replace the `try` block in `adminUpdateListingAction`:

```ts
  try {
    await adminUpdateListing({ adminId, listingId, input: parsed.data });
    revalidateListingPages(listingId);
    return { ok: true };
  } catch {
    return { ok: false, code: 'error' };
  }
```

with:

```ts
  const before = await readPriceSnapshot(listingId);
  try {
    await adminUpdateListing({ adminId, listingId, input: parsed.data });
    revalidateListingPages(listingId);
    // Fire-and-forget — flaky SMTP shouldn't block the edit flow.
    if (before) {
      void notifySubscribersOfPriceDrop({ listingId, before }).catch(() => {/* transport errors swallowed */});
    }
    return { ok: true };
  } catch {
    return { ok: false, code: 'error' };
  }
```

- [ ] **Step 3: Verify types and lint**

Run: `npx tsc --noEmit`
Expected: no errors.

Run: `npx next lint`
Expected: no new warnings or errors in the two modified files.

- [ ] **Step 4: Run the full suite**

Run: `npm test -- --run`
Expected: all unit and integration tests PASS.

- [ ] **Step 5: Commit**

```bash
git add src/features/listings/actions.ts src/features/admin/listings/actions.ts
git commit -m "feat(notifications): trigger price-drop email from both edit paths"
```

---

### Task 6: Update the profile checkbox copy

The checkbox now governs two kinds of alert, so both strings are out of date.
Only copy changes — the translation key and the database column keep the name
`notifyOnNewListing`.

**Files:**
- Modify: `src/messages/es.json` (lines 83-84)

**Interfaces:**
- Consumes: nothing.
- Produces: nothing.

- [ ] **Step 1: Rewrite the two strings**

In `src/messages/es.json`, replace:

```json
        "notifyOnNewListing": "Quiero recibir una notificación cada vez que se añade un nuevo producto o servicio",
        "notifyOnNewListingHint": "Te enviaremos un correo cuando un vecino publique algo nuevo. Puedes desactivarlo cuando quieras.",
```

with:

```json
        "notifyOnNewListing": "Quiero recibir un correo cuando haya novedades en el tablón",
        "notifyOnNewListingHint": "Te avisaremos cuando un vecino publique algo nuevo o baje el precio de un producto. Puedes desactivarlo cuando quieras.",
```

- [ ] **Step 2: Verify the file still parses and nothing else references the old text**

Run: `node -e "JSON.parse(require('fs').readFileSync('src/messages/es.json','utf8')); console.log('ok')"`
Expected: prints `ok`.

Run: `grep -rn "cada vez que se añade" src tests`
Expected: no matches.

- [ ] **Step 3: Run the full suite**

Run: `npm test -- --run`
Expected: all tests PASS.

- [ ] **Step 4: Commit**

```bash
git add src/messages/es.json
git commit -m "copy(profile): notification checkbox covers price drops too"
```

---

## Manual verification (after Task 6)

Not a substitute for the tests, but worth one pass before calling it done:

1. Start the app (`npm run dev`) with a mail catcher configured in `.env` (or
   point `SMTP_HOST` at a local MailHog/Mailpit).
2. Log in as a member with at least one other approved, opted-in neighbour in
   the database.
3. Edit one of your product listings and lower the price. Confirm one email
   arrives, addressed via BCC, reading «… ha bajado de precio: de X € a Y €».
4. Raise the price again. Confirm no email arrives.
5. Lower it once more, then hide the listing and lower it again. Confirm the
   hidden edit sends nothing.
6. Untick the checkbox in `/account/profile`, lower the price, confirm no email.
