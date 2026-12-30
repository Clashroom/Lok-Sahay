ALTER TABLE "whatsapp_links" ADD COLUMN "updatesEnabled" BOOLEAN NOT NULL DEFAULT false;
-- Existing pairings explicitly requested both OTPs and updates.
UPDATE "whatsapp_links" SET "updatesEnabled" = true WHERE "linkedAt" IS NOT NULL;
