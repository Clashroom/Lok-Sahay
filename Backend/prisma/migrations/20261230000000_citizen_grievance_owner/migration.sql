ALTER TABLE "grievances" ADD COLUMN "citizenId" TEXT;

UPDATE "grievances" AS grievance
SET "citizenId" = citizen."id"
FROM "citizens" AS citizen
WHERE grievance."phoneHash" = citizen."phoneHash"
  AND grievance."protectedFiling" = false;

ALTER TABLE "grievances"
ADD CONSTRAINT "grievances_citizenId_fkey"
FOREIGN KEY ("citizenId") REFERENCES "citizens"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "grievances_citizenId_submittedAt_idx"
ON "grievances"("citizenId", "submittedAt");