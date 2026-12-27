-- CreateTable
CREATE TABLE "staff_alerts" (
    "id" TEXT NOT NULL,
    "eventKey" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "departmentId" TEXT NOT NULL,
    "scopeKey" TEXT NOT NULL,
    "episodeId" TEXT NOT NULL,
    "ruleVersion" TEXT NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'OPEN',
    "deliveryState" TEXT NOT NULL DEFAULT 'QUEUED',
    "reasonCodes" JSONB NOT NULL,
    "metadata" JSONB NOT NULL,
    "openedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "acknowledgedBy" TEXT,
    "acknowledgedAt" TIMESTAMP(3),
    "clearedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "staff_alerts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "recurrence_decisions" (
    "id" TEXT NOT NULL,
    "pairKey" TEXT NOT NULL,
    "priorGrievanceId" TEXT NOT NULL,
    "newGrievanceId" TEXT NOT NULL,
    "decision" TEXT NOT NULL,
    "reason" TEXT,
    "decidedBy" TEXT NOT NULL,
    "decidedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "recurrence_decisions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "staff_alerts_eventKey_key" ON "staff_alerts"("eventKey");

-- CreateIndex
CREATE INDEX "staff_alerts_departmentId_state_idx" ON "staff_alerts"("departmentId", "state");

-- CreateIndex
CREATE INDEX "staff_alerts_kind_state_idx" ON "staff_alerts"("kind", "state");

-- CreateIndex
CREATE INDEX "staff_alerts_episodeId_idx" ON "staff_alerts"("episodeId");

-- CreateIndex
CREATE UNIQUE INDEX "recurrence_decisions_pairKey_key" ON "recurrence_decisions"("pairKey");

-- CreateIndex
CREATE INDEX "recurrence_decisions_priorGrievanceId_idx" ON "recurrence_decisions"("priorGrievanceId");

-- CreateIndex
CREATE INDEX "recurrence_decisions_newGrievanceId_idx" ON "recurrence_decisions"("newGrievanceId");
