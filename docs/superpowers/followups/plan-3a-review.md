# Plan 3a — Review Follow-ups

Items flagged during the final review of Plan 3a.

## Known deferred from prior plans (not addressed here)

See `docs/superpowers/followups/plan-1-review.md` and `plan-2-review.md` for items still standing. Those will be picked up by Plan 3b or Plan 4 as noted there.

## Resolved during review (committed)

- **I1** — `ResetForm` had a hardcoded `'Revisa los datos.'` fallback. Added `auth.reset.errors.generic` key and routed through `t()`.
- **I3** — `selfDeleteAction` had an unreachable `redirect('/')` after `signOut({ redirectTo: '/' })`. Removed the dead redirect and the now-unused import.

## Tracked — address in Plan 3b

- **I2** (rate-limit accounting): in `requestResetAction`, the per-IP counter is incremented before the per-email gate is consulted, which slightly over-charges the IP budget when an attacker floods a single email. Practical impact is minimal at 3-per-hour limits. Fix: check the per-email gate first, or document the ordering trade-off.
- **I4** (test coverage gap): the `selfDeleteUser` integration test doesn't seed a `PasswordResetToken`, so the token-burn branch is not exercised. Add a test variant that creates one and asserts `consumedAt` is set.

## Tracked — address in Plan 4 polish

- **M2** (i18n coupling): `ForgotForm` pulls the `rateLimited` label from `auth.login.errors` instead of having its own key. Consider giving `auth.forgot` its own `rateLimited` copy so the two flows can diverge independently.
- **M3** (double findUnique in `requestResetAction`): `requestPasswordReset` already has the user row; expanding its `select` to return `name` would save the follow-up `findUniqueOrThrow` just to fetch the name for the email template.
- **E2E flake**: `tests/e2e/listing-flow.spec.ts`'s final assertion matches `getByText('Bicicleta de prueba')` strictly — two elements match it. Narrow the selector. Pre-dates Plan 3a.
