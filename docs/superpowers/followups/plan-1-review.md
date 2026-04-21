# Plan 1 — Review Follow-ups

Items flagged during the final review of Plan 1 that we're intentionally carrying forward into later plans.

## Address in Plan 3 (admin full features + reset flows)

- **Wire `limiters.login.check()`** in the `authorize()` callback of `src/lib/auth.ts` before calling `verifyCredentials`. The limiter is defined but unused. Per-IP is fine at this scale (single container).
- **Wire `limiters.passwordReset`** when the password-reset action is built.

## Address in Plan 4 (polish)

- **i18n audit.** Move hardcoded Spanish strings into `src/messages/es.json`:
  - `src/app/(auth)/signup/SignupForm.tsx` — the two banner strings.
  - `src/app/admin/users/page.tsx` — `Todos`, table headers (`Nombre`, `Email`, `Estado`, `Creado`).
  - `src/app/admin/layout.tsx` — `Dashboard`.
  - `src/app/admin/page.tsx` — `Total`.
  - `src/app/error.tsx` — `¡Ups!`, `Volver a intentar`.
  - `src/components/ui/PasswordInput.tsx` — `Ocultar` / `Mostrar`.
  - `src/app/page.tsx` — the "Las publicaciones llegan pronto" banner copy.
- **Tighten the signup email schema.** `src/features/auth/schema.ts` currently uses a permissive regex because Zod v4's `.email()` rejected a test fixture. Switch back to `.email()` and update the test to use a valid email (e.g. `a@b.co`).
- **Vitest projects.** `fileParallelism: false` serialises all test files to avoid integration DB races. Split unit vs integration into separate projects so unit tests can parallelise again.

## Minor (pick up opportunistically)

- **Default `listUsers` filter**: currently returns `deleted` users. Consider excluding them from the default view, or exposing `deleted` as its own filter tab.
- **Signup duplicate check TOCTOU**: the explicit `findUnique` in `signupAction` can race with a concurrent submit. Rely on the DB `@unique` constraint and catch Prisma `P2002` as the "duplicate" code instead of a generic `'error'`.
- **`approvalUrl` HTML-escape**: `src/lib/email-templates.ts::newSignupAdminEmail` interpolates the URL into `href` without escaping. Low risk (server-constructed from `env.APP_URL` + UUID) but inconsistent with other fields.

## Resolved during review

- **"Admin guard dead code" (flagged as CRITICAL):** False alarm. Verified empirically that `GET /admin` and `GET /admin/users` return `307 → /login?next=...` for unauthenticated requests. Next.js 16 recognises `src/proxy.ts` as the middleware file; `npm run build` output confirms with `ƒ Proxy (Middleware)`.
- **`session: any` cast in admin actions:** Fixed — now uses `Session | null` from `next-auth`.
