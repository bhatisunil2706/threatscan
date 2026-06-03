-- Add Jira issue tracking fields to threats
ALTER TABLE "threats" ADD COLUMN IF NOT EXISTS "jiraIssueKey" TEXT;
ALTER TABLE "threats" ADD COLUMN IF NOT EXISTS "jiraIssueUrl" TEXT;

-- Create IntegrationType enum
DO $$ BEGIN
  CREATE TYPE "IntegrationType" AS ENUM ('JIRA', 'SLACK');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- Create integrations table
CREATE TABLE IF NOT EXISTS "integrations" (
  "id"        TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "type"      "IntegrationType" NOT NULL,
  "enabled"   BOOLEAN NOT NULL DEFAULT true,
  "settings"  JSONB NOT NULL DEFAULT '{}',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "integrations_pkey" PRIMARY KEY ("id")
);

-- Foreign key to projects
ALTER TABLE "integrations"
  ADD CONSTRAINT "integrations_projectId_fkey"
  FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Unique constraint: one config per type per project
ALTER TABLE "integrations"
  DROP CONSTRAINT IF EXISTS "integrations_projectId_type_key";
ALTER TABLE "integrations"
  ADD CONSTRAINT "integrations_projectId_type_key" UNIQUE ("projectId", "type");
