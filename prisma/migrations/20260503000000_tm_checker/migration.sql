-- CreateEnum
CREATE TYPE "CheckVerdict" AS ENUM ('REQUIRED', 'RECOMMENDED', 'NOT_REQUIRED');

-- CreateTable
CREATE TABLE "tm_checks" (
    "id" TEXT NOT NULL,
    "featureName" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "signals" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "verdict" "CheckVerdict" NOT NULL,
    "reasons" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "riskSignals" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "suggestedCategories" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "userId" TEXT NOT NULL,
    "projectId" TEXT,

    CONSTRAINT "tm_checks_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "tm_checks" ADD CONSTRAINT "tm_checks_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tm_checks" ADD CONSTRAINT "tm_checks_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;
