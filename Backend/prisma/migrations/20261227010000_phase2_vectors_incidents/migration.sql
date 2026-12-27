-- Phase 2 additive migration (PostgreSQL 16 compatible without pgvector extension)
-- Creates versioned search documents, narrative-free index jobs, incidents,
-- incident proposals, and idempotent incident actions. Non-destructive.

-- CreateTable
CREATE TABLE IF NOT EXISTS "search_documents" (
    "id" TEXT NOT NULL,
    "sourceKind" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "contentRevision" INTEGER NOT NULL,
    "modelId" TEXT NOT NULL,
    "modelRevision" TEXT NOT NULL,
    "preprocessingVersion" TEXT NOT NULL,
    "dimension" INTEGER NOT NULL,
    "embedding" JSONB NOT NULL,
    "indexedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "search_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "index_jobs" (
    "id" TEXT NOT NULL,
    "sourceKind" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "contentRevision" INTEGER NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'pending',
    "retryCount" INTEGER NOT NULL DEFAULT 0,
    "lastErrorCode" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "index_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "incidents" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "departmentId" TEXT NOT NULL,
    "taluka" TEXT NOT NULL,
    "locality" TEXT NOT NULL,
    "landmark" TEXT,
    "membershipRevision" INTEGER NOT NULL DEFAULT 1,
    "confirmedRevision" INTEGER,
    "confirmedBy" TEXT,
    "confirmedAt" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'PROPOSED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "incidents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "incident_proposals" (
    "id" TEXT NOT NULL,
    "incidentKey" TEXT NOT NULL,
    "candidateIds" JSONB NOT NULL,
    "reasonCodes" JSONB NOT NULL,
    "conflicts" JSONB NOT NULL,
    "score" DOUBLE PRECISION NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'PENDING',
    "candidateRevision" INTEGER NOT NULL DEFAULT 1,
    "reviewedBy" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "incident_proposals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "incident_actions" (
    "id" TEXT NOT NULL,
    "incidentId" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "requestId" TEXT NOT NULL,
    "payloadHash" TEXT NOT NULL,
    "actor" TEXT NOT NULL,
    "result" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "incident_actions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "search_documents_sourceKind_sourceId_modelId_modelRevision_key"
    ON "search_documents"("sourceKind", "sourceId", "modelId", "modelRevision");
CREATE INDEX IF NOT EXISTS "search_documents_sourceKind_modelId_modelRevision_idx"
    ON "search_documents"("sourceKind", "modelId", "modelRevision");
CREATE INDEX IF NOT EXISTS "search_documents_sourceKind_sourceId_idx"
    ON "search_documents"("sourceKind", "sourceId");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "index_jobs_sourceKind_sourceId_contentRevision_key"
    ON "index_jobs"("sourceKind", "sourceId", "contentRevision");
CREATE INDEX IF NOT EXISTS "index_jobs_state_updatedAt_idx"
    ON "index_jobs"("state", "updatedAt");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "incidents_departmentId_categoryId_status_idx"
    ON "incidents"("departmentId", "categoryId", "status");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "incident_proposals_incidentKey_state_idx"
    ON "incident_proposals"("incidentKey", "state");
CREATE INDEX IF NOT EXISTS "incident_proposals_state_updatedAt_idx"
    ON "incident_proposals"("state", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "incident_actions_requestId_key"
    ON "incident_actions"("requestId");
CREATE INDEX IF NOT EXISTS "incident_actions_incidentId_createdAt_idx"
    ON "incident_actions"("incidentId", "createdAt");
