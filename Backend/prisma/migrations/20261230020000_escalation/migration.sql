ALTER TABLE "staff_users" ADD COLUMN "staffLevel" INTEGER NOT NULL DEFAULT 0 CHECK ("staffLevel" BETWEEN 0 AND 2);
UPDATE "staff_users" SET "staffLevel" = CASE WHEN id LIKE 'SUP-%' THEN 1 ELSE 2 END
WHERE id LIKE 'SUP-%' OR id LIKE 'SR-%';
ALTER TABLE "grievances"
  ADD COLUMN "escalationLevel" INTEGER NOT NULL DEFAULT 0 CHECK ("escalationLevel" BETWEEN 0 AND 2),
  ADD COLUMN "escalationHold" TEXT,
  ADD COLUMN "slaStartedAt" TIMESTAMP(3),
  ADD COLUMN "slaCycle" INTEGER NOT NULL DEFAULT 0;
UPDATE "grievances" g SET "escalationLevel" = u."staffLevel"
FROM "staff_users" u WHERE g.assignee = u.id AND u."staffLevel" > 0;
CREATE INDEX "grievances_dueAt_idx" ON "grievances" ("dueAt");
ALTER TABLE "notifications" ADD COLUMN "recipientId" TEXT;
