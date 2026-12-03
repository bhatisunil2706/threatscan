-- Phase 4: compliance tags, linked repositories, PR checks, architecture drift

-- AlterTable
ALTER TABLE "threats" ADD COLUMN "complianceTags" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "threat_models" ADD COLUMN "staleSince" TIMESTAMP(3),
ADD COLUMN "driftSummary" JSONB;

-- CreateTable
CREATE TABLE "project_repositories" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "repo" TEXT NOT NULL,
    "defaultBranch" TEXT NOT NULL DEFAULT 'main',
    "threatModelId" TEXT,
    "prChecks" BOOLEAN NOT NULL DEFAULT true,
    "lastScan" JSONB,
    "lastScannedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" TEXT NOT NULL,

    CONSTRAINT "project_repositories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pr_checks" (
    "id" TEXT NOT NULL,
    "repositoryId" TEXT NOT NULL,
    "prNumber" INTEGER NOT NULL,
    "headSha" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "url" TEXT,
    "verdict" TEXT NOT NULL,
    "reasons" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "signals" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "commentUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pr_checks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "project_repositories_projectId_provider_repo_key" ON "project_repositories"("projectId", "provider", "repo");

-- CreateIndex
CREATE INDEX "project_repositories_provider_repo_idx" ON "project_repositories"("provider", "repo");

-- CreateIndex
CREATE UNIQUE INDEX "pr_checks_repositoryId_prNumber_headSha_key" ON "pr_checks"("repositoryId", "prNumber", "headSha");

-- AddForeignKey
ALTER TABLE "project_repositories" ADD CONSTRAINT "project_repositories_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_repositories" ADD CONSTRAINT "project_repositories_threatModelId_fkey" FOREIGN KEY ("threatModelId") REFERENCES "threat_models"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pr_checks" ADD CONSTRAINT "pr_checks_repositoryId_fkey" FOREIGN KEY ("repositoryId") REFERENCES "project_repositories"("id") ON DELETE CASCADE ON UPDATE CASCADE;
