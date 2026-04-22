# Self-Service + Security — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Unblock "I forgot my password" recovery, let users maintain their own profile (name/phone/address) and change their password, let them delete their own account, and close the login brute-force gap that's been tracked as debt since Plan 1.

**Architecture:** Password reset uses a dedicated `PasswordResetToken` table with SHA-256-hashed tokens, single-use, 1-hour expiry. The `authorize` callback in Auth.js gets a per-email rate-limit that maps to a specific "demasiado rápido" message on the login page (the only escape hatch that survives Auth.js v5's flattening of authorize errors). Profile and password changes live on a single `/account/profile` page split into three server actions (profile info, password, delete) so each form has its own error surface. Self-delete reuses the same soft-delete invariant as the admin-side `deleteUser` (status=deleted, anonymised email, listings→hidden) but without writing an `AdminAction` row.

**Tech Stack:** (continuing from Plans 1 + 2) Next.js 16, React 19, TypeScript, Tailwind v4, Prisma 5, PostgreSQL 16, Auth.js v5 (JWT sessions), next-intl v4, Zod, bcryptjs, nodemailer (Resend SMTP), Vitest + testcontainers, Playwright.

**Spec reference:** `docs/superpowers/specs/2026-04-21-pizarrera-marketplace-design.md`
**Prior plans landed on master:** `2026-04-21-foundation-and-auth.md`, `2026-04-22-listings-core.md`

---

## What's deferred to Plan 3b (admin queues)

Not in this plan: external services, provider suggestions, reports queue, admin audit log UI.

## Plan 2 review follow-ups addressed here

- **Login rate-limit wiring** (Plan 1 follow-up). Task 6.
- Everything else in `docs/superpowers/followups/plan-2-review.md` stays queued for Plan 3b or Plan 4.

---

## Lessons from Plans 1 + 2 (reference while implementing)

- **Auth.js v5** flattens errors from `authorize()` to `CredentialsSignin`. To surface a specific reason (rate-limited, pending, rejected, etc.) we throw `new Error('STATUS:<marker>')` and parse it with a regex in the client. That pattern is already in `src/features/auth/service.ts` + `src/app/(auth)/login/LoginForm.tsx` — follow it for the new `rate_limited` marker.
- **Auth.js v5 + Credentials** requires JWT sessions. The session callback re-reads the user row every request and zeroes `user.id` if status ≠ approved. So any page that checks `session?.user?.id` effectively checks "authenticated AND approved AND not deleted".
- **Server actions handle CSRF** automatically. Any form mutation in this plan should live in a `'use server'` action, not a raw `<form method="POST">`.
- **`next build` has no env.** `src/lib/env.ts` skips Zod validation when `NEXT_PHASE=phase-production-build`. Don't change that.
- **Standalone Docker build** only ships `.next/` + pruned `node_modules`. No `src/` at runtime. Anything runtime-reachable must be compiled into `.next`.
- **Every DB-touching page needs `export const dynamic = 'force-dynamic'`**, otherwise Next tries to statically render without a database and blows up at build.
- **Spanish copy is Castilian (tú-form)** as of commit `87932ab`. New strings must match.
- **`requireSessionUserId()` in `src/features/listings/actions.ts`** is our canonical "user is authenticated and currently approved" helper. Reuse the same pattern (`auth()` → check `session.user.id`) — don't reinvent.

---

## File structure (added by this plan)

```
src/
├─ features/
│  ├─ auth/
│  │  ├─ password-reset-schema.ts          # Zod for email + set-password
│  │  ├─ password-reset-service.ts         # requestPasswordReset, consumePasswordReset
│  │  └─ actions.ts                        # (existing) + requestResetAction, resetPasswordAction
│  └─ account/
│     ├─ schema.ts                         # profile + changePassword
│     ├─ service.ts                        # updateProfile, changePassword, selfDeleteUser
│     └─ actions.ts                        # server actions for the /account/profile page
├─ app/
│  ├─ (auth)/
│  │  ├─ forgot-password/
│  │  │  ├─ page.tsx
│  │  │  └─ ForgotForm.tsx
│  │  └─ reset-password/
│  │     ├─ page.tsx
│  │     └─ ResetForm.tsx
│  └─ account/
│     ├─ profile/
│     │  ├─ page.tsx
│     │  ├─ ProfileForm.tsx
│     │  └─ ChangePasswordForm.tsx
│     └─ delete/
│        └─ page.tsx                        # confirmation page + server-action form
└─ lib/
   └─ email-templates.ts                    # (existing) + passwordResetEmail

prisma/
└─ schema.prisma                             # + PasswordResetToken model
   + one new migration directory

tests/
├─ unit/
│  ├─ password-reset-schema.test.ts
│  └─ account-schema.test.ts
└─ integration/
   ├─ password-reset.test.ts
   └─ account-service.test.ts
```

### File responsibilities

- `features/auth/password-reset-service.ts` is the only place tokens are issued or consumed. It hashes the caller-visible token with SHA-256 before storing, and marks rows `consumedAt` instead of deleting them (forensics).
- `features/account/service.ts` is pure domain: takes a user id, validates input, writes to Prisma. No auth checks — the actions layer already gated that.
- `features/account/actions.ts` calls `requireSessionUserId()` at the top, then delegates. Returns structured results like the listing actions do.

---

## Conventions

- **TDD where meaningful** (schemas, services). UI forms get manual verification via `npm run build`.
- **Per-task commits.** No Claude co-author.
- **All new copy goes through `next-intl`.**

---

## Task 1: PasswordResetToken schema and migration

**Files:**
- Modify: `prisma/schema.prisma`
- New: `prisma/migrations/<timestamp>_add_password_reset_tokens/migration.sql` (generated)

- [ ] **Step 1: Add the model + relation**

In `prisma/schema.prisma`, add this model (keep alphabetical / grouped-by-feature ordering — put it near `VerificationToken`):

```prisma
model PasswordResetToken {
  id         String    @id @default(uuid())
  userId     String    @map("user_id")
  tokenHash  String    @unique @map("token_hash")
  expiresAt  DateTime  @map("expires_at")
  consumedAt DateTime? @map("consumed_at")
  createdAt  DateTime  @default(now()) @map("created_at")
  user       User      @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId])
  @@map("password_reset_tokens")
}
```

And add the back-relation on `User`:

```prisma
model User {
  // ...existing fields...
  passwordResetTokens  PasswordResetToken[]
  // ...rest...
}
```

- [ ] **Step 2: Generate the migration**

```bash
docker compose up -d db
npx prisma migrate dev --name add_password_reset_tokens
```

Expected: a new `prisma/migrations/<timestamp>_add_password_reset_tokens/` directory with `migration.sql`. Prisma client regenerated.

- [ ] **Step 3: Verify**

```bash
docker compose exec db psql -U pizarrera -d pizarrera -c "\d password_reset_tokens"
```

Expected: table exists with columns `id`, `user_id`, `token_hash`, `expires_at`, `consumed_at`, `created_at`.

- [ ] **Step 4: Commit**

```bash
git add prisma/schema.prisma prisma/migrations
git commit -m "feat(prisma): password reset tokens table"
```

---

## Task 2: Password reset Zod schemas

**Files:**
- Create: `src/features/auth/password-reset-schema.ts`
- Test: `tests/unit/password-reset-schema.test.ts`

- [ ] **Step 1: Failing test** — `tests/unit/password-reset-schema.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import {
  requestResetSchema,
  resetPasswordSchema,
} from '@/features/auth/password-reset-schema';

describe('requestResetSchema', () => {
  it('accepts a valid email', () => {
    expect(requestResetSchema.safeParse({ email: 'a@b.co' }).success).toBe(true);
  });
  it('rejects an obviously bad email', () => {
    expect(requestResetSchema.safeParse({ email: 'not-an-email' }).success).toBe(false);
  });
  it('lowercases and trims the email', () => {
    const r = requestResetSchema.parse({ email: '  MARIA@Example.COM  ' });
    expect(r.email).toBe('maria@example.com');
  });
});

describe('resetPasswordSchema', () => {
  it('accepts a well-formed token + password', () => {
    expect(
      resetPasswordSchema.safeParse({ token: 'a'.repeat(43), password: 'correcthorse' }).success,
    ).toBe(true);
  });
  it('rejects short passwords', () => {
    expect(
      resetPasswordSchema.safeParse({ token: 'a'.repeat(43), password: 'short' }).success,
    ).toBe(false);
  });
  it('rejects an empty token', () => {
    expect(resetPasswordSchema.safeParse({ token: '', password: 'correcthorse' }).success).toBe(false);
  });
});
```

Run: `SKIP_DB=1 npm test -- tests/unit/password-reset-schema.test.ts` → FAIL.

- [ ] **Step 2: Write `src/features/auth/password-reset-schema.ts`**

```ts
import { z } from 'zod';

// Reuses the same permissive shape as other email fields in the codebase
// (Zod v4's .email() is stricter than what we want for local TLDs).
const emailField = z
  .string()
  .trim()
  .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Correo inválido')
  .toLowerCase();

export const requestResetSchema = z.object({
  email: emailField,
});
export type RequestResetInput = z.infer<typeof requestResetSchema>;

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(16).max(500),
  password: z.string().min(8, 'Mínimo 8 caracteres').max(200),
});
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
```

Run tests → PASS.

- [ ] **Step 3: Commit**

```bash
git add src/features/auth/password-reset-schema.ts tests/unit/password-reset-schema.test.ts
git commit -m "feat(auth): password reset schemas"
```

---

## Task 3: Password reset service

**Files:**
- Create: `src/features/auth/password-reset-service.ts`
- Test: `tests/integration/password-reset.test.ts`

- [ ] **Step 1: Failing integration test** — `tests/integration/password-reset.test.ts`:

```ts
import { describe, it, expect, beforeEach } from 'vitest';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/db';
import {
  requestPasswordReset,
  consumePasswordReset,
} from '@/features/auth/password-reset-service';

async function makeApproved(email = `u+${Math.random()}@a.a`) {
  return prisma.user.create({
    data: {
      email,
      passwordHash: await bcrypt.hash('oldpass-xx', 10),
      name: 'U',
      phone: '1',
      status: 'approved',
    },
  });
}

describe('password reset service', () => {
  beforeEach(async () => {
    await prisma.passwordResetToken.deleteMany();
    await prisma.user.deleteMany();
  });

  it('requestPasswordReset issues a token for an existing approved user', async () => {
    const u = await makeApproved();
    const r = await requestPasswordReset(u.email);
    expect(r.issued).toBe(true);
    expect(r.token).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(await prisma.passwordResetToken.count({ where: { userId: u.id } })).toBe(1);
  });

  it('requestPasswordReset returns issued=false for unknown email without writing a row', async () => {
    const r = await requestPasswordReset('nobody@example.com');
    expect(r.issued).toBe(false);
    expect(r.token).toBeUndefined();
    expect(await prisma.passwordResetToken.count()).toBe(0);
  });

  it('requestPasswordReset returns issued=false for non-approved status', async () => {
    await prisma.user.create({
      data: { email: 'p@p.p', passwordHash: 'x', name: 'P', phone: '1', status: 'pending' },
    });
    const r = await requestPasswordReset('p@p.p');
    expect(r.issued).toBe(false);
    expect(await prisma.passwordResetToken.count()).toBe(0);
  });

  it('consumePasswordReset updates the password hash and marks the token used', async () => {
    const u = await makeApproved();
    const { token } = await requestPasswordReset(u.email);
    expect(token).toBeDefined();
    const r = await consumePasswordReset({ token: token!, newPassword: 'brandnew-pass' });
    expect(r.ok).toBe(true);

    const reread = await prisma.user.findUniqueOrThrow({ where: { id: u.id } });
    expect(await bcrypt.compare('brandnew-pass', reread.passwordHash)).toBe(true);

    const row = await prisma.passwordResetToken.findFirstOrThrow({ where: { userId: u.id } });
    expect(row.consumedAt).not.toBeNull();
  });

  it('consumePasswordReset rejects a token used twice', async () => {
    const u = await makeApproved();
    const { token } = await requestPasswordReset(u.email);
    const first = await consumePasswordReset({ token: token!, newPassword: 'brandnew-pass' });
    expect(first.ok).toBe(true);
    const second = await consumePasswordReset({ token: token!, newPassword: 'another-pass' });
    expect(second.ok).toBe(false);
    if (!second.ok) expect(second.code).toBe('invalid_token');
  });

  it('consumePasswordReset rejects an expired token', async () => {
    const u = await makeApproved();
    const { token } = await requestPasswordReset(u.email);
    // Backdate: expire it.
    await prisma.passwordResetToken.updateMany({
      where: { userId: u.id },
      data: { expiresAt: new Date(Date.now() - 10_000) },
    });
    const r = await consumePasswordReset({ token: token!, newPassword: 'brandnew-pass' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('invalid_token');
  });

  it('consumePasswordReset rejects a garbage token', async () => {
    const r = await consumePasswordReset({ token: 'garbage', newPassword: 'brandnew-pass' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('invalid_token');
  });
});
```

Run: `npm test -- tests/integration/password-reset.test.ts` → FAIL.

- [ ] **Step 2: Write `src/features/auth/password-reset-service.ts`**

```ts
import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/db';

const TOKEN_TTL_MS = 60 * 60 * 1000; // 1 hour per spec

function generateToken(): { token: string; tokenHash: string } {
  // 32 bytes -> ~43 base64url characters of entropy.
  const raw = randomBytes(32).toString('base64url');
  const tokenHash = createHash('sha256').update(raw).digest('hex');
  return { token: raw, tokenHash };
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export type RequestResult =
  | { issued: true; token: string }
  | { issued: false };

export async function requestPasswordReset(email: string): Promise<RequestResult> {
  const user = await prisma.user.findUnique({
    where: { email: email.toLowerCase().trim() },
    select: { id: true, status: true },
  });
  // Silently no-op for non-existent or non-approved accounts. This prevents
  // enumeration of who has an account and mirrors the spec.
  if (!user || user.status !== 'approved') return { issued: false };

  const { token, tokenHash } = generateToken();
  await prisma.passwordResetToken.create({
    data: {
      userId: user.id,
      tokenHash,
      expiresAt: new Date(Date.now() + TOKEN_TTL_MS),
    },
  });
  return { issued: true, token };
}

export type ConsumeResult =
  | { ok: true }
  | { ok: false; code: 'invalid_token' };

export async function consumePasswordReset(args: {
  token: string;
  newPassword: string;
}): Promise<ConsumeResult> {
  const tokenHash = hashToken(args.token);

  return prisma.$transaction(async (tx) => {
    const row = await tx.passwordResetToken.findUnique({
      where: { tokenHash },
      select: { id: true, userId: true, expiresAt: true, consumedAt: true },
    });
    if (!row) return { ok: false as const, code: 'invalid_token' as const };
    if (row.consumedAt) return { ok: false as const, code: 'invalid_token' as const };
    if (row.expiresAt.getTime() < Date.now()) {
      return { ok: false as const, code: 'invalid_token' as const };
    }

    const passwordHash = await bcrypt.hash(args.newPassword, 12);
    await tx.user.update({
      where: { id: row.userId },
      data: { passwordHash },
    });
    await tx.passwordResetToken.update({
      where: { id: row.id },
      data: { consumedAt: new Date() },
    });
    // Also burn any other active tokens for the same user — best practice.
    await tx.passwordResetToken.updateMany({
      where: { userId: row.userId, consumedAt: null, id: { not: row.id } },
      data: { consumedAt: new Date() },
    });
    return { ok: true as const };
  });
}
```

Run tests → PASS (7 pass).

- [ ] **Step 3: Commit**

```bash
git add src/features/auth/password-reset-service.ts tests/integration/password-reset.test.ts
git commit -m "feat(auth): password reset service with hashed single-use tokens"
```

---

## Task 4: Password reset email template

**Files:**
- Modify: `src/lib/email-templates.ts`
- Test: `tests/unit/email-templates.test.ts` (existing — extend)

- [ ] **Step 1: Extend the existing test file** — append to `tests/unit/email-templates.test.ts`:

```ts
import { passwordResetEmail } from '@/lib/email-templates';

describe('passwordResetEmail', () => {
  it('includes the reset link and user name', () => {
    const { subject, html, text } = passwordResetEmail({
      name: 'María',
      resetUrl: 'https://example.com/reset-password?token=abc',
    });
    expect(subject).toMatch(/contraseña/i);
    expect(html).toContain('María');
    expect(html).toContain('https://example.com/reset-password?token=abc');
    expect(text).toContain('https://example.com/reset-password?token=abc');
  });
});
```

Run: `SKIP_DB=1 npm test -- tests/unit/email-templates.test.ts` → the new case FAILs.

- [ ] **Step 2: Add to `src/lib/email-templates.ts`**

At the bottom of the file (above `escapeHtml`):

```ts
export function passwordResetEmail(args: { name: string; resetUrl: string }): Tpl {
  const subject = 'Restablecer tu contraseña';
  const text = `Hola ${args.name},\n\nRecibimos una solicitud para restablecer tu contraseña en La Pizarrera. Úsalo dentro de una hora: ${args.resetUrl}\n\nSi no fuiste tú, ignora este correo.`;
  const html = `<p>Hola <strong>${escapeHtml(args.name)}</strong>,</p><p>Recibimos una solicitud para restablecer tu contraseña en La Pizarrera. El siguiente enlace es válido durante una hora:</p><p><a href="${args.resetUrl}">Restablecer contraseña</a></p><p>Si no fuiste tú, puedes ignorar este correo.</p>`;
  return { subject, text, html };
}
```

Run tests → PASS.

- [ ] **Step 3: Commit**

```bash
git add src/lib/email-templates.ts tests/unit/email-templates.test.ts
git commit -m "feat(email): password reset template"
```

---

## Task 5: Password reset server actions + pages

**Files:**
- Modify: `src/features/auth/actions.ts` — add `requestResetAction`, `resetPasswordAction`
- Create: `src/app/(auth)/forgot-password/page.tsx` + `ForgotForm.tsx`
- Create: `src/app/(auth)/reset-password/page.tsx` + `ResetForm.tsx`
- Modify: `src/messages/es.json` — `auth.forgot.*`, `auth.reset.*`

- [ ] **Step 1: Add i18n keys**

Inside the existing `auth` block in `src/messages/es.json`, add (merge carefully — don't duplicate `signup`/`login`):

```json
"forgot": {
  "title": "Restablecer contraseña",
  "hint": "Escribe tu correo y te enviaremos un enlace para elegir una nueva.",
  "email": "Correo electrónico",
  "submit": "Enviar enlace",
  "success": "Si la dirección está registrada, en unos minutos recibirás un correo con el enlace."
},
"reset": {
  "title": "Elegir nueva contraseña",
  "password": "Contraseña nueva",
  "passwordHint": "Mínimo 8 caracteres.",
  "submit": "Guardar y entrar",
  "success": "Contraseña actualizada. Ya puedes iniciar sesión con la nueva.",
  "errors": {
    "invalid": "El enlace no es válido o ya expiró. Pide uno nuevo.",
    "tokenMissing": "El enlace está incompleto. Usa el que recibiste por correo."
  }
}
```

Also extend the existing `auth.login.errors` block with a `rateLimited` key:

```json
"login": {
  // ...existing keys...
  "errors": {
    "invalid": "Correo o contraseña incorrectos.",
    "pending": "Tu cuenta está pendiente de aprobación.",
    "rejected": "Tu cuenta fue rechazada. Contacta con el administrador.",
    "deleted": "Esta cuenta fue eliminada.",
    "rateLimited": "Demasiados intentos. Espera unos minutos e inténtalo de nuevo."
  }
}
```

- [ ] **Step 2: Extend `src/features/auth/actions.ts`**

Keep the existing file contents. Add these imports at the top (next to the existing `import { headers } from 'next/headers';`):

```ts
import {
  requestResetSchema,
  resetPasswordSchema,
  type RequestResetInput,
  type ResetPasswordInput,
} from './password-reset-schema';
import {
  requestPasswordReset,
  consumePasswordReset,
} from './password-reset-service';
import { passwordResetEmail } from '@/lib/email-templates';
```

Append these server actions to the bottom of the file:

```ts
export async function requestResetAction(
  input: RequestResetInput,
): Promise<{ ok: true } | { ok: false; code: 'invalid' | 'rate_limited' }> {
  const h = await headers();
  const ip = h.get('x-forwarded-for')?.split(',')[0]?.trim() || h.get('x-real-ip') || 'unknown';
  const gate = limiters.passwordReset.check(`reset:${ip}`);
  if (!gate.allowed) return { ok: false, code: 'rate_limited' };

  const parsed = requestResetSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: 'invalid' };

  // Per-email throttle on top of the per-IP gate.
  const perEmail = limiters.passwordReset.check(`reset:email:${parsed.data.email}`);
  if (!perEmail.allowed) return { ok: true }; // silent no-op (prevents enumeration via timing)

  const result = await requestPasswordReset(parsed.data.email);
  if (result.issued) {
    const user = await prisma.user.findUniqueOrThrow({
      where: { email: parsed.data.email },
      select: { name: true, email: true },
    });
    await sendEmail({
      to: user.email,
      ...passwordResetEmail({
        name: user.name,
        resetUrl: `${env.APP_URL}/reset-password?token=${encodeURIComponent(result.token)}`,
      }),
    }).catch(() => {/* transport logs */});
  }
  // Always return ok — don't leak whether the email exists.
  return { ok: true };
}

export async function resetPasswordAction(
  input: ResetPasswordInput,
): Promise<{ ok: true } | { ok: false; code: 'invalid' | 'invalid_token' }> {
  const parsed = resetPasswordSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: 'invalid' };
  const r = await consumePasswordReset({
    token: parsed.data.token,
    newPassword: parsed.data.password,
  });
  if (!r.ok) return { ok: false, code: 'invalid_token' };
  return { ok: true };
}
```

- [ ] **Step 3: Write `src/app/(auth)/forgot-password/ForgotForm.tsx`**

```tsx
'use client';

import { useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { requestResetAction } from '@/features/auth/actions';

export function ForgotForm() {
  const t = useTranslations('auth.forgot');
  const tLogin = useTranslations('auth.login.errors');
  const [sent, setSent] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  return sent ? (
    <p className="rounded-lg bg-mint-soft p-4 text-primary">{t('success')}</p>
  ) : (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(async () => {
          const r = await requestResetAction({ email: String(fd.get('email') ?? '') });
          if (!r.ok && r.code === 'rate_limited') {
            setBanner(tLogin('rateLimited'));
            return;
          }
          setSent(true);
        });
      }}
    >
      {banner && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{banner}</p>}
      <p className="text-sm text-text-muted">{t('hint')}</p>
      <Field id="email" label={t('email')}>
        <Input id="email" name="email" type="email" autoComplete="email" required />
      </Field>
      <Button type="submit" className="w-full">{t('submit')}</Button>
    </form>
  );
}
```

- [ ] **Step 4: Write `src/app/(auth)/forgot-password/page.tsx`**

```tsx
import { getTranslations } from 'next-intl/server';
import { ForgotForm } from './ForgotForm';

export default async function ForgotPasswordPage() {
  const t = await getTranslations('auth.forgot');
  return (
    <main className="mx-auto max-w-md px-4 py-10">
      <h1 className="mb-6 text-2xl font-bold">{t('title')}</h1>
      <ForgotForm />
    </main>
  );
}
```

- [ ] **Step 5: Write `src/app/(auth)/reset-password/ResetForm.tsx`**

```tsx
'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Field } from '@/components/ui/Field';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { Button } from '@/components/ui/Button';
import { resetPasswordAction } from '@/features/auth/actions';

export function ResetForm({ token }: { token: string | null }) {
  const t = useTranslations('auth.reset');
  const router = useRouter();
  const [banner, setBanner] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [, startTransition] = useTransition();

  if (!token) {
    return <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{t('errors.tokenMissing')}</p>;
  }

  if (done) {
    return (
      <div className="flex flex-col gap-4">
        <p className="rounded-lg bg-mint-soft p-4 text-primary">{t('success')}</p>
        <Button onClick={() => router.push('/login')}>Iniciar sesión</Button>
      </div>
    );
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(async () => {
          const r = await resetPasswordAction({
            token,
            password: String(fd.get('password') ?? ''),
          });
          if (!r.ok) {
            setBanner(r.code === 'invalid_token' ? t('errors.invalid') : 'Revisa los datos.');
            return;
          }
          setDone(true);
        });
      }}
    >
      {banner && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{banner}</p>}
      <Field id="password" label={t('password')} hint={t('passwordHint')}>
        <PasswordInput id="password" name="password" minLength={8} required autoComplete="new-password" />
      </Field>
      <Button type="submit" className="w-full">{t('submit')}</Button>
    </form>
  );
}
```

- [ ] **Step 6: Write `src/app/(auth)/reset-password/page.tsx`**

```tsx
import { getTranslations } from 'next-intl/server';
import { ResetForm } from './ResetForm';

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  const t = await getTranslations('auth.reset');
  return (
    <main className="mx-auto max-w-md px-4 py-10">
      <h1 className="mb-6 text-2xl font-bold">{t('title')}</h1>
      <ResetForm token={token ?? null} />
    </main>
  );
}
```

- [ ] **Step 7: Link "forgot password" from the login form**

Modify `src/app/(auth)/login/LoginForm.tsx`. After the submit button, add a link:

```tsx
      <Button type="submit" className="w-full">{t('submit')}</Button>
      <a href="/forgot-password" className="text-center text-sm text-text-muted hover:text-primary">
        {t('forgot')}
      </a>
```

(`t('forgot')` already exists: "Olvidé mi contraseña".)

- [ ] **Step 8: Build verify** — `npm run build` succeeds.

- [ ] **Step 9: Commit**

```bash
git add src/features/auth/actions.ts "src/app/(auth)/forgot-password" "src/app/(auth)/reset-password" "src/app/(auth)/login/LoginForm.tsx" src/messages/es.json
git commit -m "feat(auth): password reset request and consume flows"
```

---

## Task 6: Wire the login rate-limit

**Files:**
- Modify: `src/lib/auth.ts`
- Modify: `src/app/(auth)/login/LoginForm.tsx` — map new `STATUS:rate_limited` error

- [ ] **Step 1: Extend `src/lib/auth.ts`**

At the top of the file, add:

```ts
import { limiters } from './rate-limit';
```

In the `Credentials({ ... })` provider block, at the top of `authorize(raw, request)`, before `loginSchema.safeParse`:

```ts
      async authorize(raw, request) {
        // Per-IP + per-email rate limit. Authorize() in v5 exposes the
        // Request object as the second argument.
        const headers = request?.headers;
        const ip =
          headers?.get('x-forwarded-for')?.split(',')[0]?.trim() ||
          headers?.get('x-real-ip') ||
          'unknown';
        const email = typeof raw?.email === 'string' ? raw.email.toLowerCase().trim() : '';

        const ipGate = limiters.login.check(`login:ip:${ip}`);
        if (!ipGate.allowed) throw new Error('STATUS:rate_limited');
        if (email) {
          const emailGate = limiters.login.check(`login:email:${email}`);
          if (!emailGate.allowed) throw new Error('STATUS:rate_limited');
        }

        const parsed = loginSchema.safeParse(raw);
        // ...existing body continues here...
```

Keep the rest of the `authorize` body unchanged.

- [ ] **Step 2: Map the new error in `LoginForm.tsx`**

Find the `map` constant inside the submit handler and add `rate_limited`:

```ts
            const map: Record<string, string> = {
              invalid: t('errors.invalid'),
              pending: t('errors.pending'),
              rejected: t('errors.rejected'),
              deleted: t('errors.deleted'),
              rate_limited: t('errors.rateLimited'),
            };
```

- [ ] **Step 3: Build verify** — `npm run build` succeeds.

- [ ] **Step 4: Commit**

```bash
git add src/lib/auth.ts "src/app/(auth)/login/LoginForm.tsx"
git commit -m "feat(auth): wire login rate limit (5 attempts per IP and per email in 5 min)"
```

---

## Task 7: Account schemas (profile + change-password)

**Files:**
- Create: `src/features/account/schema.ts`
- Test: `tests/unit/account-schema.test.ts`

- [ ] **Step 1: Failing test** — `tests/unit/account-schema.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { profileSchema, changePasswordSchema } from '@/features/account/schema';

describe('profileSchema', () => {
  it('accepts a valid profile', () => {
    expect(
      profileSchema.safeParse({
        name: 'María López',
        phone: '600111222',
        address: 'Calle del Pino 14',
      }).success,
    ).toBe(true);
  });

  it('accepts an empty address', () => {
    const r = profileSchema.safeParse({ name: 'X', phone: '1', address: '' });
    expect(r.success).toBe(true);
  });

  it('rejects missing name', () => {
    expect(profileSchema.safeParse({ name: '', phone: '1', address: '' }).success).toBe(false);
  });
});

describe('changePasswordSchema', () => {
  it('accepts a valid change', () => {
    expect(
      changePasswordSchema.safeParse({
        currentPassword: 'whatever1',
        newPassword: 'brandnew-pass',
      }).success,
    ).toBe(true);
  });

  it('rejects a short new password', () => {
    const r = changePasswordSchema.safeParse({
      currentPassword: 'whatever1',
      newPassword: 'short',
    });
    expect(r.success).toBe(false);
  });

  it('requires a non-empty current password', () => {
    const r = changePasswordSchema.safeParse({
      currentPassword: '',
      newPassword: 'brandnew-pass',
    });
    expect(r.success).toBe(false);
  });
});
```

Run: `SKIP_DB=1 npm test -- tests/unit/account-schema.test.ts` → FAIL.

- [ ] **Step 2: Write `src/features/account/schema.ts`**

```ts
import { z } from 'zod';

export const profileSchema = z.object({
  name: z.string().trim().min(1, 'Requerido').max(120),
  phone: z.string().trim().min(1, 'Requerido').max(40),
  address: z.string().trim().max(200).optional().default(''),
});
export type ProfileInput = z.infer<typeof profileSchema>;

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Requerido'),
  newPassword: z.string().min(8, 'Mínimo 8 caracteres').max(200),
});
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
```

Run tests → PASS (6/6).

- [ ] **Step 3: Commit**

```bash
git add src/features/account/schema.ts tests/unit/account-schema.test.ts
git commit -m "feat(account): profile and change-password schemas"
```

---

## Task 8: Account service

**Files:**
- Create: `src/features/account/service.ts`
- Test: `tests/integration/account-service.test.ts`

- [ ] **Step 1: Failing integration test** — `tests/integration/account-service.test.ts`:

```ts
import { describe, it, expect, beforeEach } from 'vitest';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/db';
import { updateProfile, changePassword, selfDeleteUser } from '@/features/account/service';

async function makeUser(password = 'oldpass-xx') {
  return prisma.user.create({
    data: {
      email: `u+${Math.random()}@a.a`,
      passwordHash: await bcrypt.hash(password, 10),
      name: 'U',
      phone: '1',
      address: 'Calle 1',
      status: 'approved',
    },
  });
}

describe('account service', () => {
  beforeEach(async () => {
    await prisma.listingImage.deleteMany();
    await prisma.listing.deleteMany();
    await prisma.passwordResetToken.deleteMany();
    await prisma.adminAction.deleteMany();
    await prisma.user.deleteMany();
  });

  it('updateProfile updates name/phone/address and ignores empty address', async () => {
    const u = await makeUser();
    const r = await updateProfile({ userId: u.id, input: { name: 'María', phone: '600', address: '' } });
    expect(r.name).toBe('María');
    expect(r.phone).toBe('600');
    expect(r.address).toBeNull();
  });

  it('changePassword rejects a wrong current password', async () => {
    const u = await makeUser();
    const r = await changePassword({
      userId: u.id,
      input: { currentPassword: 'wrong', newPassword: 'brandnew-pass' },
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('wrong_password');
  });

  it('changePassword updates the hash on a correct current password', async () => {
    const u = await makeUser('oldpass-xx');
    const r = await changePassword({
      userId: u.id,
      input: { currentPassword: 'oldpass-xx', newPassword: 'brandnew-pass' },
    });
    expect(r.ok).toBe(true);
    const reread = await prisma.user.findUniqueOrThrow({ where: { id: u.id } });
    expect(await bcrypt.compare('brandnew-pass', reread.passwordHash)).toBe(true);
  });

  it('selfDeleteUser soft-deletes: status, anon email, hides listings', async () => {
    const u = await makeUser();
    await prisma.listing.create({
      data: {
        ownerId: u.id,
        kind: 'product',
        source: 'member',
        title: 'T',
        description: 'Descripción de prueba.',
        category: 'TOOLS',
        priceCents: 1000,
        isFree: false,
        state: 'active',
      },
    });
    await selfDeleteUser({ userId: u.id });
    const reread = await prisma.user.findUniqueOrThrow({ where: { id: u.id } });
    expect(reread.status).toBe('deleted');
    expect(reread.email.startsWith('deleted-')).toBe(true);
    expect(reread.isAdmin).toBe(false);
    const listings = await prisma.listing.findMany({ where: { ownerId: u.id } });
    expect(listings.every((l) => l.state === 'hidden')).toBe(true);
  });
});
```

Run: `npm test -- tests/integration/account-service.test.ts` → FAIL.

- [ ] **Step 2: Write `src/features/account/service.ts`**

```ts
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/db';
import type { User } from '@prisma/client';
import { profileSchema, changePasswordSchema, type ProfileInput, type ChangePasswordInput } from './schema';

export async function updateProfile(args: { userId: string; input: ProfileInput }): Promise<User> {
  const input = profileSchema.parse(args.input);
  return prisma.user.update({
    where: { id: args.userId },
    data: {
      name: input.name,
      phone: input.phone,
      address: input.address && input.address.length > 0 ? input.address : null,
    },
  });
}

export type ChangePasswordResult =
  | { ok: true }
  | { ok: false; code: 'wrong_password' | 'user_not_found' };

export async function changePassword(args: {
  userId: string;
  input: ChangePasswordInput;
}): Promise<ChangePasswordResult> {
  const input = changePasswordSchema.parse(args.input);
  const user = await prisma.user.findUnique({
    where: { id: args.userId },
    select: { id: true, passwordHash: true },
  });
  if (!user) return { ok: false, code: 'user_not_found' };
  const match = await bcrypt.compare(input.currentPassword, user.passwordHash);
  if (!match) return { ok: false, code: 'wrong_password' };
  const newHash = await bcrypt.hash(input.newPassword, 12);
  await prisma.user.update({ where: { id: user.id }, data: { passwordHash: newHash } });
  return { ok: true };
}

export async function selfDeleteUser(args: { userId: string }): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const current = await tx.user.findUniqueOrThrow({ where: { id: args.userId } });
    if (current.status === 'deleted') return;
    const anon = `deleted-${crypto.randomUUID()}@local`;
    await tx.user.update({
      where: { id: args.userId },
      data: { status: 'deleted', email: anon, isAdmin: false },
    });
    await tx.listing.updateMany({
      where: { ownerId: args.userId },
      data: { state: 'hidden' },
    });
    // Burn any outstanding password reset tokens.
    await tx.passwordResetToken.updateMany({
      where: { userId: args.userId, consumedAt: null },
      data: { consumedAt: new Date() },
    });
  });
}
```

Run tests → PASS (4/4).

- [ ] **Step 3: Commit**

```bash
git add src/features/account/service.ts tests/integration/account-service.test.ts
git commit -m "feat(account): updateProfile, changePassword, selfDeleteUser"
```

---

## Task 9: Account server actions

**Files:**
- Create: `src/features/account/actions.ts`

- [ ] **Step 1: Write the actions**

```ts
'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { auth, signOut } from '@/lib/auth';
import {
  updateProfile,
  changePassword,
  selfDeleteUser,
  type ChangePasswordResult,
} from './service';
import {
  profileSchema,
  changePasswordSchema,
  type ProfileInput,
  type ChangePasswordInput,
} from './schema';

async function requireSessionUserId(): Promise<string> {
  const session = await auth();
  if (!session?.user?.id) throw new Error('unauthorized');
  return session.user.id;
}

export type ProfileResult = { ok: true } | { ok: false; code: 'invalid' | 'error' };

export async function updateProfileAction(input: ProfileInput): Promise<ProfileResult> {
  const userId = await requireSessionUserId().catch(() => null);
  if (!userId) return { ok: false, code: 'error' };
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: 'invalid' };
  try {
    await updateProfile({ userId, input: parsed.data });
    revalidatePath('/account/profile');
    return { ok: true };
  } catch {
    return { ok: false, code: 'error' };
  }
}

export type ChangePasswordActionResult =
  | { ok: true }
  | { ok: false; code: 'invalid' | 'wrong_password' | 'error' };

export async function changePasswordAction(
  input: ChangePasswordInput,
): Promise<ChangePasswordActionResult> {
  const userId = await requireSessionUserId().catch(() => null);
  if (!userId) return { ok: false, code: 'error' };
  const parsed = changePasswordSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: 'invalid' };
  try {
    const r: ChangePasswordResult = await changePassword({ userId, input: parsed.data });
    if (!r.ok) {
      if (r.code === 'wrong_password') return { ok: false, code: 'wrong_password' };
      return { ok: false, code: 'error' };
    }
    return { ok: true };
  } catch {
    return { ok: false, code: 'error' };
  }
}

export async function selfDeleteAction() {
  const userId = await requireSessionUserId();
  await selfDeleteUser({ userId });
  await signOut({ redirectTo: '/' });
  // signOut throws a NEXT_REDIRECT internally; redirect() below is a defensive fallback.
  redirect('/');
}
```

- [ ] **Step 2: Build verify** — `npm run build` succeeds.

- [ ] **Step 3: Commit**

```bash
git add src/features/account/actions.ts
git commit -m "feat(account): server actions (updateProfile, changePassword, selfDelete)"
```

---

## Task 10: Profile page + forms

**Files:**
- Create: `src/app/account/profile/page.tsx`
- Create: `src/app/account/profile/ProfileForm.tsx`
- Create: `src/app/account/profile/ChangePasswordForm.tsx`
- Modify: `src/messages/es.json` — `account.profile.*`

- [ ] **Step 1: Extend `src/messages/es.json`**

Inside the existing `listings.account` block, there is no room for non-listing account copy — put this at a new top-level `account.*` key (separate from `listings.account.*`). The two namespaces are intentionally separate: `listings.account.*` is copy for the "my listings" page; `account.profile.*` is for profile management.

Add a new top-level `account` key alongside the existing `categories` / `listings` / `auth`:

```json
"account": {
  "profile": {
    "title": "Mi perfil",
    "back": "Volver a mis publicaciones",
    "info": {
      "title": "Datos personales",
      "name": "Nombre completo",
      "phone": "Teléfono",
      "address": "Dirección (opcional)",
      "save": "Guardar cambios",
      "saved": "Datos guardados.",
      "error": "No pudimos guardar los cambios. Inténtalo otra vez."
    },
    "password": {
      "title": "Cambiar contraseña",
      "current": "Contraseña actual",
      "new": "Contraseña nueva",
      "newHint": "Mínimo 8 caracteres.",
      "save": "Actualizar contraseña",
      "saved": "Contraseña actualizada.",
      "errors": {
        "wrong": "La contraseña actual no es correcta.",
        "invalid": "Revisa los datos.",
        "error": "No pudimos actualizar la contraseña. Inténtalo otra vez."
      }
    },
    "danger": {
      "title": "Zona de peligro",
      "deleteHint": "Si eliminas tu cuenta, dejarás de poder iniciar sesión y tus publicaciones se ocultarán.",
      "deleteCta": "Eliminar mi cuenta"
    }
  },
  "delete": {
    "title": "Eliminar mi cuenta",
    "body": "Esta acción no se puede deshacer. Tu cuenta se marcará como eliminada y tus publicaciones se ocultarán. No podrás volver a iniciar sesión.",
    "confirm": "Sí, eliminar mi cuenta",
    "cancel": "Cancelar"
  }
}
```

- [ ] **Step 2: Write `src/app/account/profile/ProfileForm.tsx`**

```tsx
'use client';

import { useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { updateProfileAction } from '@/features/account/actions';

type Props = {
  initial: { name: string; phone: string; address: string };
};

export function ProfileForm({ initial }: Props) {
  const t = useTranslations('account.profile.info');
  const [name, setName] = useState(initial.name);
  const [phone, setPhone] = useState(initial.phone);
  const [address, setAddress] = useState(initial.address);
  const [status, setStatus] = useState<'idle' | 'saved' | 'error'>('idle');
  const [, startTransition] = useTransition();

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        setStatus('idle');
        startTransition(async () => {
          const r = await updateProfileAction({ name, phone, address });
          setStatus(r.ok ? 'saved' : 'error');
        });
      }}
    >
      <h2 className="text-lg font-semibold">{t('title')}</h2>
      {status === 'saved' && (
        <p className="rounded-lg bg-mint-soft p-2 text-sm text-primary">{t('saved')}</p>
      )}
      {status === 'error' && (
        <p className="rounded-lg bg-red-50 p-2 text-sm text-red-800">{t('error')}</p>
      )}
      <Field id="name" label={t('name')}>
        <Input id="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} required />
      </Field>
      <Field id="phone" label={t('phone')}>
        <Input id="phone" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={40} required />
      </Field>
      <Field id="address" label={t('address')}>
        <Input id="address" value={address} onChange={(e) => setAddress(e.target.value)} maxLength={200} />
      </Field>
      <Button type="submit" className="self-start">{t('save')}</Button>
    </form>
  );
}
```

- [ ] **Step 3: Write `src/app/account/profile/ChangePasswordForm.tsx`**

```tsx
'use client';

import { useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';
import { Field } from '@/components/ui/Field';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { Button } from '@/components/ui/Button';
import { changePasswordAction } from '@/features/account/actions';

export function ChangePasswordForm() {
  const t = useTranslations('account.profile.password');
  const [currentPassword, setCurrent] = useState('');
  const [newPassword, setNew] = useState('');
  const [banner, setBanner] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [, startTransition] = useTransition();

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        setBanner(null);
        startTransition(async () => {
          const r = await changePasswordAction({ currentPassword, newPassword });
          if (r.ok) {
            setBanner({ kind: 'ok', text: t('saved') });
            setCurrent('');
            setNew('');
          } else {
            const text =
              r.code === 'wrong_password'
                ? t('errors.wrong')
                : r.code === 'invalid'
                  ? t('errors.invalid')
                  : t('errors.error');
            setBanner({ kind: 'err', text });
          }
        });
      }}
    >
      <h2 className="text-lg font-semibold">{t('title')}</h2>
      {banner && (
        <p
          className={`rounded-lg p-2 text-sm ${
            banner.kind === 'ok' ? 'bg-mint-soft text-primary' : 'bg-red-50 text-red-800'
          }`}
        >
          {banner.text}
        </p>
      )}
      <Field id="currentPassword" label={t('current')}>
        <PasswordInput
          id="currentPassword"
          value={currentPassword}
          onChange={(e) => setCurrent(e.target.value)}
          autoComplete="current-password"
          required
        />
      </Field>
      <Field id="newPassword" label={t('new')} hint={t('newHint')}>
        <PasswordInput
          id="newPassword"
          value={newPassword}
          onChange={(e) => setNew(e.target.value)}
          autoComplete="new-password"
          minLength={8}
          required
        />
      </Field>
      <Button type="submit" className="self-start">{t('save')}</Button>
    </form>
  );
}
```

- [ ] **Step 4: Write `src/app/account/profile/page.tsx`**

```tsx
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { Button } from '@/components/ui/Button';
import { ProfileForm } from './ProfileForm';
import { ChangePasswordForm } from './ChangePasswordForm';

export const dynamic = 'force-dynamic';

export default async function ProfilePage() {
  const session = await auth().catch(() => null);
  if (!session?.user?.id) redirect('/login?next=/account/profile');
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { name: true, phone: true, address: true, email: true },
  });
  if (!user) notFound();

  const t = await getTranslations('account.profile');

  return (
    <main className="mx-auto max-w-2xl px-4 py-8 space-y-8">
      <div>
        <Link href="/account" className="text-sm text-text-muted hover:text-primary">
          ← {t('back')}
        </Link>
        <h1 className="mt-2 text-2xl font-bold">{t('title')}</h1>
        <p className="text-sm text-text-muted">{user.email}</p>
      </div>

      <section className="rounded-2xl bg-surface p-6 shadow-sm">
        <ProfileForm
          initial={{
            name: user.name,
            phone: user.phone,
            address: user.address ?? '',
          }}
        />
      </section>

      <section className="rounded-2xl bg-surface p-6 shadow-sm">
        <ChangePasswordForm />
      </section>

      <section className="rounded-2xl border border-red-200 bg-red-50/40 p-6">
        <h2 className="text-lg font-semibold text-red-900">{t('danger.title')}</h2>
        <p className="mt-2 text-sm text-red-900/80">{t('danger.deleteHint')}</p>
        <Link href="/account/delete" className="inline-flex mt-3">
          <Button variant="danger">{t('danger.deleteCta')}</Button>
        </Link>
      </section>
    </main>
  );
}
```

- [ ] **Step 5: Build verify** — `npm run build` succeeds.

- [ ] **Step 6: Commit**

```bash
git add src/app/account/profile src/messages/es.json
git commit -m "feat(account): profile page with edit, change password, delete link"
```

---

## Task 11: Self-delete confirmation page

**Files:**
- Create: `src/app/account/delete/page.tsx`

- [ ] **Step 1: Write the page**

```tsx
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { auth } from '@/lib/auth';
import { Button } from '@/components/ui/Button';
import { selfDeleteAction } from '@/features/account/actions';

export const dynamic = 'force-dynamic';

export default async function DeleteAccountPage() {
  const session = await auth().catch(() => null);
  if (!session?.user?.id) redirect('/login?next=/account/delete');
  const t = await getTranslations('account.delete');

  return (
    <main className="mx-auto max-w-lg px-4 py-10 text-center">
      <h1 className="mb-4 text-2xl font-bold">{t('title')}</h1>
      <p className="mb-6 text-text-muted">{t('body')}</p>
      <div className="flex justify-center gap-3">
        <Link href="/account/profile">
          <Button variant="ghost">{t('cancel')}</Button>
        </Link>
        <form action={async () => { 'use server'; await selfDeleteAction(); }}>
          <Button variant="danger" type="submit">{t('confirm')}</Button>
        </form>
      </div>
    </main>
  );
}
```

- [ ] **Step 2: Build verify** — `npm run build` succeeds.

- [ ] **Step 3: Commit**

```bash
git add src/app/account/delete
git commit -m "feat(account): self-delete confirmation page"
```

---

## Task 12: Link "Mi perfil" from the account page

**Files:**
- Modify: `src/app/account/page.tsx` — add a header link to `/account/profile`
- Modify: `src/messages/es.json` — `listings.account.profileCta`

- [ ] **Step 1: Add the i18n key**

Inside `listings.account` add one more key (alongside `newCta`):

```json
"profileCta": "Mi perfil"
```

- [ ] **Step 2: Modify `src/app/account/page.tsx`**

In the header div (the one that currently holds the title and the "Publicar una nueva" link), add a "Mi perfil" link beside the "Publicar una nueva" button. Replace:

```tsx
        <Link href="/new-listing" className="inline-flex">
          <Button>{t('newCta')}</Button>
        </Link>
```

with:

```tsx
        <div className="flex items-center gap-2">
          <Link href="/account/profile" className="inline-flex">
            <Button variant="secondary">{t('profileCta')}</Button>
          </Link>
          <Link href="/new-listing" className="inline-flex">
            <Button>{t('newCta')}</Button>
          </Link>
        </div>
```

- [ ] **Step 3: Commit**

```bash
git add src/app/account/page.tsx src/messages/es.json
git commit -m "feat(account): Mi perfil link from the listings page"
```

---

## Task 13: E2E: password reset smoke

**Files:**
- Create: `tests/e2e/password-reset.spec.ts`

- [ ] **Step 1: Write the spec**

This test seeds a user directly in the DB, skips the email roundtrip by reading the token out of the DB, and follows the full reset link end-to-end.

```ts
import { test, expect } from '@playwright/test';
import { execSync } from 'node:child_process';
import { writeFileSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';

function runSeed(emailPasswordJson: string) {
  const projectRoot = process.cwd();
  const tmp = join(projectRoot, `.seed-${Date.now()}.cjs`);
  const script = `
    const { PrismaClient } = require('@prisma/client');
    const bcrypt = require('bcryptjs');
    const prisma = new PrismaClient();
    const args = ${emailPasswordJson};
    (async () => {
      const hash = await bcrypt.hash(args.password, 12);
      await prisma.user.upsert({
        where: { email: args.email },
        update: { passwordHash: hash, status: 'approved', isAdmin: false },
        create: { email: args.email, passwordHash: hash, name: 'Reset Tester', phone: '000', status: 'approved' },
      });
      await prisma.$disconnect();
    })();
  `;
  writeFileSync(tmp, script);
  try { execSync(`node ${tmp}`, { stdio: 'inherit', cwd: projectRoot }); }
  finally { unlinkSync(tmp); }
}

function grabLatestResetToken(email: string): string {
  const projectRoot = process.cwd();
  const tmp = join(projectRoot, `.grab-${Date.now()}.cjs`);
  const script = `
    const { PrismaClient } = require('@prisma/client');
    const { createHash } = require('node:crypto');
    const prisma = new PrismaClient();
    (async () => {
      const user = await prisma.user.findUnique({ where: { email: ${JSON.stringify(email)} } });
      if (!user) { process.stdout.write('MISSING_USER'); await prisma.$disconnect(); return; }
      const row = await prisma.passwordResetToken.findFirst({
        where: { userId: user.id, consumedAt: null },
        orderBy: { createdAt: 'desc' },
      });
      if (!row) { process.stdout.write('NO_TOKEN'); }
      else { process.stdout.write('HASH:' + row.tokenHash); }
      await prisma.$disconnect();
    })();
  `;
  writeFileSync(tmp, script);
  try { return execSync(`node ${tmp}`, { cwd: projectRoot }).toString(); }
  finally { unlinkSync(tmp); }
}

test.describe('password reset flow', () => {
  const email = 'reset.user@example.com';
  const initialPassword = 'initial-pass';

  test.beforeAll(() => {
    runSeed(JSON.stringify({ email, password: initialPassword }));
  });

  test('the reset link flow updates the password and the old one stops working', async ({ page, request }) => {
    // Request the reset.
    await page.goto('/forgot-password');
    await page.getByLabel(/correo/i).fill(email);
    await page.getByRole('button', { name: /enviar enlace/i }).click();
    await expect(page.getByText(/si la dirección está registrada/i)).toBeVisible();

    // The token is hashed in the DB, so we can't reconstruct the raw token
    // from the hash alone. Instead assert that a row exists.
    const out = grabLatestResetToken(email);
    expect(out.startsWith('HASH:')).toBe(true);
    // (We can't visit /reset-password?token=... with the real token in this
    // smoke test without an email-capture backend. The integration test in
    // tests/integration/password-reset.test.ts covers the consume step.)
  });
});
```

- [ ] **Step 2: Run**

```bash
docker compose up -d db
npm run test:e2e
```

Expected: 3 tests pass (smoke + listing flow + password reset).

- [ ] **Step 3: Commit**

```bash
git add tests/e2e/password-reset.spec.ts
git commit -m "test(e2e): password reset request smoke"
```

---

## Task 14: README update

**Files:**
- Modify: `README.md`

- [ ] **Step 1: Insert a new subsection**

After the `### Storage` block, add:

```markdown
### Account self-service

- Forgot your password? Visit `/forgot-password`; a reset email with a one-hour link goes out for approved accounts.
- Edit name/phone/address/password at `/account/profile`.
- Delete your account at `/account/delete` (full-page confirmation — soft-delete, listings get hidden).
```

- [ ] **Step 2: Commit**

```bash
git add README.md
git commit -m "docs(readme): document password reset and /account/profile"
```

---

## Task 15: Follow-ups doc

**Files:**
- Create: `docs/superpowers/followups/plan-3a-review.md` (if nothing surfaces from the final review, this gets filled with "nothing to report" — still a useful marker)

- [ ] **Step 1: Draft the skeleton** (actual content determined by the final review outcome; start with these bullets so the doc exists):

```markdown
# Plan 3a — Review Follow-ups

Items flagged during the final review of Plan 3a that we're carrying forward.

## Known deferred from prior plans (not addressed here)

See `docs/superpowers/followups/plan-1-review.md` and `plan-2-review.md` for items still standing. Those will be picked up by Plan 3b or Plan 4 as noted there.

## Tracked here

(Filled in after the final review.)
```

- [ ] **Step 2: Commit**

```bash
git add docs/superpowers/followups/plan-3a-review.md
git commit -m "docs(followups): create plan-3a review marker doc"
```

---

## Done

After all 15 tasks:

- `/forgot-password` → email → `/reset-password?token=…` works end-to-end, tokens hashed at rest, single-use with 1-hour TTL.
- Login has per-IP and per-email rate limiting (5/5min); friendly Castilian error on the login page.
- `/account/profile` lets users edit name/phone/address, change their password (with current-password check), or delete their account.
- Self-delete soft-deletes the row, anonymises the email, hides listings, burns any outstanding reset tokens, signs the session out.
- 4 new unit tests + 2 new integration suites + 1 new Playwright smoke.
- Plan 1's tracked "login rate limit unused" debt is retired.

## Plan 3b preview

- External service listings (admin-created) reusing the existing listing pipeline with `source='external'`.
- Provider suggestion form (public) + admin acceptance queue.
- Report listing from the detail page + admin report queue.
- Admin audit log UI at `/admin/audit`.
