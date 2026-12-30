-- Controlled Complainant Identity Disclosure (CCID)

CREATE TYPE "DisclosureStatus" AS ENUM (
  'PENDING_ADMIN',
  'APPROVED',
  'REJECTED',
  'WITHDRAWN',
  'ACCESSED',
  'EXPIRED',
  'REVOKED'
);

CREATE TABLE "synthetic_complainant_records" (
  "id" TEXT NOT NULL,
  "grievanceId" TEXT NOT NULL,
  "citizenRef" TEXT NOT NULL,
  "fullNameMasked" TEXT NOT NULL,
  "fullNameEnc" BYTEA NOT NULL,
  "mobileMasked" TEXT NOT NULL,
  "mobileEnc" BYTEA NOT NULL,
  "emailMasked" TEXT,
  "emailEnc" BYTEA,
  "addressEnc" BYTEA NOT NULL,
  "passportPhotoDataEnc" BYTEA,
  "verified" BOOLEAN NOT NULL DEFAULT true,
  "isSyntheticDemo" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "synthetic_complainant_records_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "synthetic_complainant_records_grievanceId_key" ON "synthetic_complainant_records"("grievanceId");
CREATE INDEX "synthetic_complainant_records_grievanceId_idx" ON "synthetic_complainant_records"("grievanceId");

CREATE TABLE "identity_disclosure_requests" (
  "id" TEXT NOT NULL,
  "requestReference" TEXT NOT NULL,
  "grievanceId" TEXT NOT NULL,
  "departmentId" TEXT NOT NULL,
  "requestedBy" TEXT NOT NULL,
  "reasonCategory" TEXT NOT NULL,
  "encryptedJustification" BYTEA NOT NULL,
  "requestedFields" JSONB NOT NULL,
  "approvedFields" JSONB NOT NULL DEFAULT '[]',
  "status" "DisclosureStatus" NOT NULL DEFAULT 'PENDING_ADMIN',
  "reviewedBy" TEXT,
  "reviewedAt" TIMESTAMP(3),
  "rejectionReason" TEXT,
  "expiresAt" TIMESTAMP(3),
  "revision" INTEGER NOT NULL DEFAULT 1,
  "isSyntheticDemo" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "identity_disclosure_requests_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "identity_disclosure_requests_requestReference_key" ON "identity_disclosure_requests"("requestReference");
CREATE INDEX "identity_disclosure_requests_grievanceId_status_idx" ON "identity_disclosure_requests"("grievanceId", "status");
CREATE INDEX "identity_disclosure_requests_departmentId_status_idx" ON "identity_disclosure_requests"("departmentId", "status");
CREATE INDEX "identity_disclosure_requests_requestedBy_status_idx" ON "identity_disclosure_requests"("requestedBy", "status");
CREATE INDEX "identity_disclosure_requests_status_createdAt_idx" ON "identity_disclosure_requests"("status", "createdAt");

CREATE TABLE "identity_disclosure_grants" (
  "id" TEXT NOT NULL,
  "requestId" TEXT NOT NULL,
  "authorizedUserId" TEXT NOT NULL,
  "approvedFields" JSONB NOT NULL,
  "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "consumedAt" TIMESTAMP(3),
  "revokedAt" TIMESTAMP(3),
  "revocationReason" TEXT,
  CONSTRAINT "identity_disclosure_grants_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "identity_disclosure_grants_requestId_key" ON "identity_disclosure_grants"("requestId");
CREATE INDEX "identity_disclosure_grants_authorizedUserId_expiresAt_idx" ON "identity_disclosure_grants"("authorizedUserId", "expiresAt");

CREATE TABLE "identity_disclosure_access_logs" (
  "id" TEXT NOT NULL,
  "requestId" TEXT NOT NULL,
  "grievanceId" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "actorRole" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "fieldNames" JSONB NOT NULL,
  "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "outcome" TEXT NOT NULL,
  CONSTRAINT "identity_disclosure_access_logs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "identity_disclosure_access_logs_requestId_timestamp_idx" ON "identity_disclosure_access_logs"("requestId", "timestamp");
CREATE INDEX "identity_disclosure_access_logs_grievanceId_timestamp_idx" ON "identity_disclosure_access_logs"("grievanceId", "timestamp");

CREATE TABLE "disclosure_misuse_reports" (
  "id" TEXT NOT NULL,
  "reportReference" TEXT NOT NULL,
  "requestId" TEXT NOT NULL,
  "grievanceId" TEXT NOT NULL,
  "citizenId" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "descriptionEnc" BYTEA NOT NULL,
  "evidenceNote" TEXT,
  "excludedActors" JSONB NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'OPEN_OVERSIGHT',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "disclosure_misuse_reports_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "disclosure_misuse_reports_reportReference_key" ON "disclosure_misuse_reports"("reportReference");
CREATE INDEX "disclosure_misuse_reports_requestId_idx" ON "disclosure_misuse_reports"("requestId");
CREATE INDEX "disclosure_misuse_reports_citizenId_createdAt_idx" ON "disclosure_misuse_reports"("citizenId", "createdAt");
CREATE INDEX "disclosure_misuse_reports_status_createdAt_idx" ON "disclosure_misuse_reports"("status", "createdAt");

ALTER TABLE "identity_disclosure_grants"
  ADD CONSTRAINT "identity_disclosure_grants_requestId_fkey"
  FOREIGN KEY ("requestId") REFERENCES "identity_disclosure_requests"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "identity_disclosure_access_logs"
  ADD CONSTRAINT "identity_disclosure_access_logs_requestId_fkey"
  FOREIGN KEY ("requestId") REFERENCES "identity_disclosure_requests"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "disclosure_misuse_reports"
  ADD CONSTRAINT "disclosure_misuse_reports_requestId_fkey"
  FOREIGN KEY ("requestId") REFERENCES "identity_disclosure_requests"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
