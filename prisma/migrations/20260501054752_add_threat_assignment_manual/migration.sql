-- AlterTable
ALTER TABLE "threats" ADD COLUMN     "assigneeId" TEXT,
ADD COLUMN     "isManual" BOOLEAN NOT NULL DEFAULT false;

-- AddForeignKey
ALTER TABLE "threats" ADD CONSTRAINT "threats_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
