ALTER TABLE "attachments"
  ALTER COLUMN "content" DROP NOT NULL,
  ADD COLUMN "storageKey" TEXT;
