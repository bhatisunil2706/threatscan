-- Migration: rbac_roles_scope
-- Replaces GlobalRole enum (ADMIN/MEMBER/READONLY) with 5-role system
-- Adds UserScope enum and scope column to users
-- Adds mustChangePassword, invitedById columns to users
-- Adds UserProjectAccess table for CUSTOM scope

-- ── Step 1: add new enum types ────────────────────────────────────────────────

CREATE TYPE "GlobalRole_new" AS ENUM (
  'ADMIN',
  'DEVELOPER',
  'SECURITY_CHAMPION',
  'POLICY_MANAGER',
  'READONLY'
);

CREATE TYPE "UserScope" AS ENUM (
  'ENTIRE_ORG',
  'USERS_PROJECTS',
  'CUSTOM'
);

-- ── Step 2: migrate existing role data ────────────────────────────────────────
-- MEMBER → DEVELOPER, keep ADMIN and READONLY as-is

ALTER TABLE users
  ADD COLUMN "globalRole_new" "GlobalRole_new" NOT NULL DEFAULT 'DEVELOPER';

UPDATE users SET "globalRole_new" = 
  CASE "globalRole"::text
    WHEN 'ADMIN'    THEN 'ADMIN'::"GlobalRole_new"
    WHEN 'READONLY' THEN 'READONLY'::"GlobalRole_new"
    ELSE                 'DEVELOPER'::"GlobalRole_new"
  END;

-- ── Step 3: swap columns ──────────────────────────────────────────────────────

ALTER TABLE users DROP COLUMN "globalRole";
ALTER TABLE users RENAME COLUMN "globalRole_new" TO "globalRole";

-- Drop old enum type
DROP TYPE "GlobalRole";
ALTER TYPE "GlobalRole_new" RENAME TO "GlobalRole";

-- ── Step 4: add scope + invite columns to users ───────────────────────────────

ALTER TABLE users
  ADD COLUMN "scope"              "UserScope" NOT NULL DEFAULT 'ENTIRE_ORG',
  ADD COLUMN "mustChangePassword" BOOLEAN     NOT NULL DEFAULT false,
  ADD COLUMN "invitedById"        TEXT;

-- ── Step 5: create UserProjectAccess table ────────────────────────────────────

CREATE TABLE "user_project_access" (
  "id"        TEXT         NOT NULL,
  "userId"    TEXT         NOT NULL,
  "projectId" TEXT         NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "user_project_access_pkey"       PRIMARY KEY ("id"),
  CONSTRAINT "user_project_access_userId_fkey"
    FOREIGN KEY ("userId")    REFERENCES "users"("id")    ON DELETE CASCADE,
  CONSTRAINT "user_project_access_projectId_fkey"
    FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE CASCADE,
  CONSTRAINT "user_project_access_userId_projectId_key"
    UNIQUE ("userId", "projectId")
);
