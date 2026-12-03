-- Phase 2: editable DFD, threat library, framework-neutral threats

-- AlterTable
ALTER TABLE "threat_models" ADD COLUMN "dfd" JSONB,
ADD COLUMN "dfdConfirmedAt" TIMESTAMP(3),
ADD COLUMN "engines" TEXT[] DEFAULT ARRAY['STRIDE']::TEXT[],
ADD COLUMN "riskScore" INTEGER;

-- AlterTable
ALTER TABLE "threats" ADD COLUMN "framework" TEXT NOT NULL DEFAULT 'STRIDE',
ADD COLUMN "category" TEXT,
ADD COLUMN "libraryId" TEXT,
ADD COLUMN "elementId" TEXT,
ADD COLUMN "fingerprint" TEXT,
ADD COLUMN "cweIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN "capecIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN "references" JSONB,
ADD COLUMN "riskScore" INTEGER;

-- CreateIndex
CREATE INDEX "threats_threatModelId_fingerprint_idx" ON "threats"("threatModelId", "fingerprint");
