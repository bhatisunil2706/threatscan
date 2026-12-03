-- Backfill schema objects that earlier migrations never created (they were
-- added with `prisma db push`). Everything is guarded, so this is a no-op on
-- databases that already have them.

-- IntegrationType.BITBUCKET
ALTER TYPE "IntegrationType" ADD VALUE IF NOT EXISTS 'BITBUCKET';

-- threat_models.authMechanisms
ALTER TABLE "threat_models" ADD COLUMN IF NOT EXISTS "authMechanisms" JSONB;

-- project_diagrams
CREATE TABLE IF NOT EXISTS "project_diagrams" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "diagramType" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "mermaidCode" TEXT NOT NULL,
    "notes" TEXT,
    "repoSlug" TEXT,
    "branch" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" TEXT NOT NULL,

    CONSTRAINT "project_diagrams_pkey" PRIMARY KEY ("id")
);

-- diagrams (threatModelId is added by the next migration)
CREATE TABLE IF NOT EXISTS "diagrams" (
    "id" TEXT NOT NULL,
    "diagramType" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "mermaidCode" TEXT NOT NULL,
    "notes" TEXT,
    "repoSlug" TEXT NOT NULL,
    "repoFullName" TEXT,
    "branch" TEXT NOT NULL,
    "contextFiles" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" TEXT NOT NULL,

    CONSTRAINT "diagrams_pkey" PRIMARY KEY ("id")
);

-- Foreign keys (skipped if they already exist)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'project_diagrams_projectId_fkey') THEN
    ALTER TABLE "project_diagrams" ADD CONSTRAINT "project_diagrams_projectId_fkey"
      FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'project_diagrams_createdById_fkey') THEN
    ALTER TABLE "project_diagrams" ADD CONSTRAINT "project_diagrams_createdById_fkey"
      FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'diagrams_createdById_fkey') THEN
    ALTER TABLE "diagrams" ADD CONSTRAINT "diagrams_createdById_fkey"
      FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
