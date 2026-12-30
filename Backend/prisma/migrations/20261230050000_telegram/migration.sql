CREATE TABLE "telegram_links" (
  "citizenId" TEXT PRIMARY KEY REFERENCES "citizens"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "chatId" TEXT UNIQUE,
  "linkedAt" TIMESTAMP(3),
  "startHash" TEXT UNIQUE,
  "expiresAt" TIMESTAMP(3)
);

ALTER TABLE "notifications"
  ADD COLUMN "telegramState" TEXT,
  ADD COLUMN "telegramAttempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "telegramNext" TIMESTAMP(3);
