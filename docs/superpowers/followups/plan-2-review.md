# Plan 2 — Review Follow-ups

Items flagged during the final review of Plan 2 that we're carrying forward.

## Address in Plan 3 (admin full features + reset flows)

- **Symmetric error surface on owner actions.** `setListingStateAction` and `deleteListingAction` throw on `auth()` failure rather than returning `{ ok: false }` like `createListingAction` and `updateListingAction`. In practice the guarded pages unreachable unauthenticated callers, but the inconsistency is worth fixing when the admin-side listing mutations are added.
- **Whitelist listing states in `listOwnListings`.** Currently returns every state; if the Prisma enum gains `deleted` (or anything else) later, the account page silently renders it. Add an explicit `state: { in: ['active', 'sold', 'hidden'] }`.
- **Image-path ownership validation in `createListingSchema`.** Any client can POST an `images[].path` that points at somebody else's file. No data-exfiltration risk (uploads are already public), but the listing would reference a foreign image. Check that every path exists on disk and was uploaded by the same user (track uploads in the DB or embed the uploader in the path, e.g. `uploads/<userId>/…`).

## Address in Plan 4 (polish)

- **`FilterBar` uses `defaultValue` / `defaultChecked`.** After a `router.push` the controls can briefly show stale values. Switch to controlled-from-`useSearchParams`.
- **Remove no-op `Suspense` wrappers.** `page.tsx`, `products/page.tsx`, `services/page.tsx` wrap already-awaited data. No streaming benefit; delete or push the fetch into a child.
- **Test gap: ownership rejection on `deleteListing`.** Only `updateListing`'s cross-user case is tested. Add the missing delete test for completeness.

## Resolved during review (committed)

- Schema: `onlyFree` now literal `'1'|'true'` instead of `z.coerce.boolean()`.
- E2E: `process.cwd()` replaced the hardcoded absolute project path.
- Listing detail: `isApproved` renamed to `isLoggedIn` (what it actually checks).
- Account page: inline Spanish ("Gratis", `€${…}`) replaced with i18n + `Intl.NumberFormat`.
- PhotoCarousel: prev/next `aria-label` values pulled from `listings.nav.*`.
- `requireApprovedUser` → `requireSessionUserId` with an inline comment explaining the transitive guarantee.
