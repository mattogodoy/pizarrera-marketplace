-- Adds indexes matching the two hot query shapes:
-- 1. `searchListings` on home/products/services: filters by state (in
--    ['active','sold']) and orders by createdAt DESC.
-- 2. `listOwnListings` on /account: filters by ownerId + state, orders by
--    state then createdAt.
-- The existing (kind, state) and (owner_id) indexes stay — they cover
-- per-kind filters and bare owner lookups respectively.

-- CreateIndex
CREATE INDEX "listings_state_created_at_idx" ON "listings"("state", "created_at");

-- CreateIndex
CREATE INDEX "listings_owner_id_state_idx" ON "listings"("owner_id", "state");

-- DropIndex (subsumed by the new compound index above)
DROP INDEX "listings_owner_id_idx";
