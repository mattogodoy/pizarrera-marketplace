-- Opt-in (default-true) flag for the per-listing notification email.
-- Existing rows pick up the default automatically — every approved
-- neighbour is opted in retroactively unless they later disable it.
ALTER TABLE "users"
  ADD COLUMN "notify_on_new_listing" BOOLEAN NOT NULL DEFAULT true;
