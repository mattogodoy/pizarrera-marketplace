# Plan 3b — Review Follow-ups

Items flagged during the final review of Plan 3b.

## Resolved / addressed during this plan

- Plan 2 I2 (reset rate-limit ordering) — Task 1.
- Plan 3a I4 (token-burn test coverage) — Task 16.

## Resolved during final review (committed)

- **I1** — admin-side `banOwnerByReport` and `deleteUser` now burn outstanding password-reset tokens for the target user, matching the self-delete flow's behaviour.
- **I2** — `rejectSuggestionAction` now redirects to `/admin/suggestions` after writing, matching the accept/hide/ban/dismiss pattern. Previously the user was stranded on the detail page with the form hidden.
- **M2** — `deleteExternalServiceAction` errors no longer silently disappear; the form call site now catches non-redirect errors and surfaces the banner, while re-throwing the Next-redirect digest so navigation still works.

## Tracked — i18n debt (Plan 4 polish)

New hardcoded Spanish strings in JSX introduced by Plan 3b:

- `src/app/admin/page.tsx` lines 22–25 — the last three `<Stat>` labels (`Servicios externos`, `Sugerencias pendientes`, `Reportes abiertos`) and the existing `Total` tile.
- `src/app/admin/reports/[id]/page.tsx` — the `<dl>` labels (`Motivo:`, `Detalles:`, `Reportado por:`) and the "Ver publicación" link.
- `src/app/admin/suggestions/[id]/page.tsx` — the `<dl>` labels (`Categoría:`, `Contacto:`, `Sugerido por:`, `Estado:`).

Folds into the broader i18n audit already tracked across `plan-1-review.md` + `plan-2-review.md`.

## Tracked — smaller items

- **M3** — the audit log UI renders `targetType:<prefix>…` for each row, which reads as `report:abc123…` for a `banned_user` action. The owner identity is already in the snapshot but isn't surfaced visually. Consider enriching the audit row display (or at least the `banned_user` case) to include the owner's recorded email/name from the snapshot.
- **M4** — `banOwnerByReport` has a distinct code path for external listings (owner is null → hide only). No integration test covers that branch. Add a variant that sets up a `source='external'` listing, reports it, calls `banOwnerByReport`, and asserts the listing is hidden and the snapshot contains the `'external listing — no owner to ban'` note.
- **Pre-existing E2E flake** — `tests/e2e/listing-flow.spec.ts`'s final `getByText('Bicicleta de prueba')` matches two elements with accumulated seed data. Pre-dates Plan 3b, logged for completeness.

## Known deferred from earlier plans

See `plan-1-review.md`, `plan-2-review.md`, `plan-3a-review.md` for older items still standing.
