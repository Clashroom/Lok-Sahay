ALTER TABLE "citizen_otps" ADD COLUMN "attempts" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "grievances" ADD COLUMN "workflow" JSONB NOT NULL DEFAULT '{}';
CREATE INDEX "grievances_phoneHash_idx" ON "grievances" ("phoneHash");
CREATE TABLE "portal_events" (
  "id" TEXT PRIMARY KEY,
  "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "actor" TEXT NOT NULL,
  "role" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "target" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "detail" TEXT NOT NULL
);
