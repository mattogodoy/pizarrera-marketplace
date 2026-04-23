-- AlterTable
ALTER TABLE "users" ADD COLUMN     "is_main_admin" BOOLEAN NOT NULL DEFAULT false;

-- Backfill: promote the oldest existing admin to main admin. For fresh DBs
-- this UPDATE hits zero rows; the seed script designates the bootstrap
-- admin as main at runtime.
UPDATE "users"
SET "is_main_admin" = true
WHERE "id" = (
  SELECT "id" FROM "users"
  WHERE "is_admin" = true AND "status" = 'approved'
  ORDER BY "created_at" ASC
  LIMIT 1
);
