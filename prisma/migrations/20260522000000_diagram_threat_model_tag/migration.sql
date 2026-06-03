-- AlterTable: add optional threatModelId tag to standalone diagrams
-- Column uses camelCase to match the rest of the diagrams table convention.
ALTER TABLE "diagrams" ADD COLUMN "threatModelId" TEXT;

-- AddForeignKey
ALTER TABLE "diagrams" ADD CONSTRAINT "diagrams_threatModelId_fkey"
  FOREIGN KEY ("threatModelId") REFERENCES "threat_models"("id") ON DELETE SET NULL ON UPDATE CASCADE;
