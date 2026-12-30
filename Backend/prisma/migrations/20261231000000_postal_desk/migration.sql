-- AlterEnum
ALTER TYPE "StaffRole" ADD VALUE IF NOT EXISTS 'POSTAL_DESK';

-- AlterTable
ALTER TABLE "grievances" ADD COLUMN IF NOT EXISTS "source" TEXT NOT NULL DEFAULT 'CITIZEN_PORTAL';

-- AlterTable
ALTER TABLE "attachments" ADD COLUMN IF NOT EXISTS "isPostalScan" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE IF NOT EXISTS "postal_mail_items" (
    "id" TEXT NOT NULL,
    "slipCode" TEXT NOT NULL,
    "uploadedById" TEXT NOT NULL,
    "departmentId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'QUEUED_OCR',
    "isComplaint" BOOLEAN,
    "classificationReason" TEXT,
    "ocrProvider" TEXT,
    "ocrModel" TEXT,
    "ocrTextEnc" BYTEA,
    "ocrConfidence" DOUBLE PRECISION,
    "extractedDraft" JSONB,
    "grievanceId" TEXT,
    "errorCode" TEXT,
    "errorMessage" TEXT,
    "retryCount" INTEGER NOT NULL DEFAULT 0,
    "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "handledAt" TIMESTAMP(3),
    "handledById" TEXT,
    "imagesPurgedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "postal_mail_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "postal_mail_pages" (
    "id" TEXT NOT NULL,
    "mailItemId" TEXT NOT NULL,
    "pageNumber" INTEGER NOT NULL,
    "mimeType" TEXT NOT NULL,
    "contentEnc" BYTEA NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "postal_mail_pages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "grievances_source_status_idx" ON "grievances"("source", "status");
CREATE INDEX IF NOT EXISTS "attachments_isPostalScan_grievanceId_idx" ON "attachments"("isPostalScan", "grievanceId");
CREATE UNIQUE INDEX IF NOT EXISTS "postal_mail_items_slipCode_key" ON "postal_mail_items"("slipCode");
CREATE UNIQUE INDEX IF NOT EXISTS "postal_mail_items_grievanceId_key" ON "postal_mail_items"("grievanceId");
CREATE INDEX IF NOT EXISTS "postal_mail_items_status_nextAttemptAt_idx" ON "postal_mail_items"("status", "nextAttemptAt");
CREATE INDEX IF NOT EXISTS "postal_mail_items_uploadedById_createdAt_idx" ON "postal_mail_items"("uploadedById", "createdAt");
CREATE INDEX IF NOT EXISTS "postal_mail_items_departmentId_status_idx" ON "postal_mail_items"("departmentId", "status");
CREATE UNIQUE INDEX IF NOT EXISTS "postal_mail_pages_mailItemId_pageNumber_key" ON "postal_mail_pages"("mailItemId", "pageNumber");
CREATE INDEX IF NOT EXISTS "postal_mail_pages_mailItemId_idx" ON "postal_mail_pages"("mailItemId");

-- AddForeignKey
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'postal_mail_items_grievanceId_fkey') THEN
    ALTER TABLE "postal_mail_items" ADD CONSTRAINT "postal_mail_items_grievanceId_fkey" FOREIGN KEY ("grievanceId") REFERENCES "grievances"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'postal_mail_pages_mailItemId_fkey') THEN
    ALTER TABLE "postal_mail_pages" ADD CONSTRAINT "postal_mail_pages_mailItemId_fkey" FOREIGN KEY ("mailItemId") REFERENCES "postal_mail_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
