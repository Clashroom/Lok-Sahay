-- A previous chat ID cannot establish consent or ownership on WhatsApp.
DROP TABLE "telegram_links";
ALTER TABLE "notifications" DROP COLUMN "telegramState", DROP COLUMN "telegramAttempts", DROP COLUMN "telegramNext";

CREATE TABLE "whatsapp_links" (
  "citizenId" TEXT PRIMARY KEY REFERENCES "citizens"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "numberHash" TEXT UNIQUE,
  "numberEnc" BYTEA,
  "linkedAt" TIMESTAMP(3),
  "startHash" TEXT UNIQUE,
  "expiresAt" TIMESTAMP(3)
);

ALTER TABLE "notifications"
  ADD COLUMN "whatsappState" TEXT,
  ADD COLUMN "whatsappAttempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "whatsappNext" TIMESTAMP(3);
