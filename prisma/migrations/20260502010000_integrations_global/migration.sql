-- Make projectId nullable to support org-wide (global) integrations
ALTER TABLE "integrations" ALTER COLUMN "projectId" DROP NOT NULL;

-- Drop the old unique constraint (covers non-null projectId only)
ALTER TABLE "integrations" DROP CONSTRAINT IF EXISTS "integrations_projectId_type_key";

-- Partial unique index: one global integration per type (projectId IS NULL)
CREATE UNIQUE INDEX IF NOT EXISTS "integrations_global_type_unique"
  ON "integrations" ("type")
  WHERE "projectId" IS NULL;

-- Partial unique index: one integration per project per type (projectId IS NOT NULL)
CREATE UNIQUE INDEX IF NOT EXISTS "integrations_project_type_unique"
  ON "integrations" ("projectId", "type")
  WHERE "projectId" IS NOT NULL;
