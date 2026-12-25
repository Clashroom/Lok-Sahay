CREATE TABLE "attachments" (
  "id" TEXT PRIMARY KEY,
  "grievanceId" TEXT NOT NULL REFERENCES "grievances"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "name" TEXT NOT NULL,
  "content" BYTEA NOT NULL
);
CREATE INDEX "attachments_grievanceId_idx" ON "attachments"("grievanceId");
CREATE TABLE "callbacks" (
  "id" TEXT PRIMARY KEY,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "name" TEXT NOT NULL,
  "phone" TEXT NOT NULL,
  "topic" TEXT NOT NULL
);
