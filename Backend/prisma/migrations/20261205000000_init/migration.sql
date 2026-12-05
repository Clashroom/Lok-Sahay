CREATE TABLE "citizens" (
  "id" TEXT PRIMARY KEY,
  "phoneHash" TEXT NOT NULL UNIQUE,
  "phoneMasked" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL
);

CREATE TABLE "citizen_otps" (
  "id" TEXT PRIMARY KEY,
  "citizenId" TEXT NOT NULL,
  "codeHash" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "consumed" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "citizen_otps_citizenId_fkey" FOREIGN KEY ("citizenId") REFERENCES "citizens"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "citizen_otps_citizenId_createdAt_idx" ON "citizen_otps"("citizenId", "createdAt");

CREATE TYPE "StaffRole" AS ENUM ('OFFICER', 'ADMIN');
CREATE TYPE "GrievanceStatus" AS ENUM ('RECEIVED', 'PENDING_REVIEW', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'CLOSED', 'REOPENED');
CREATE TYPE "GateOutcome" AS ENUM ('AUTO_ROUTED', 'HUMAN_REVIEW');

CREATE TABLE "staff_users" (
  "id" TEXT PRIMARY KEY,
  "displayName" TEXT NOT NULL,
  "passwordHash" TEXT NOT NULL,
  "role" "StaffRole" NOT NULL,
  "departmentId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL
);

CREATE TABLE "categories" (
  "id" TEXT PRIMARY KEY,
  "category" TEXT NOT NULL,
  "subcategory" TEXT NOT NULL,
  "responsibleDepartmentId" TEXT NOT NULL,
  "defaultAssignee" TEXT NOT NULL,
  "slaDays" INTEGER NOT NULL,
  "sensitive" BOOLEAN NOT NULL,
  "identityHiding" BOOLEAN NOT NULL,
  "defaultPriority" TEXT NOT NULL,
  "autoResolutionAllowed" BOOLEAN NOT NULL
);

CREATE TABLE "departments" (
  "id" TEXT PRIMARY KEY,
  "name" TEXT NOT NULL,
  "serviceScope" TEXT NOT NULL,
  "jurisdictionType" TEXT NOT NULL,
  "jurisdictionMapping" TEXT NOT NULL,
  "contactChannel" TEXT NOT NULL,
  "contactEmailDemo" TEXT NOT NULL,
  "mockWebhookId" TEXT NOT NULL
);

CREATE TABLE "historical_cases" (
  "id" TEXT PRIMARY KEY,
  "complaintText" TEXT NOT NULL,
  "categoryId" TEXT NOT NULL,
  "departmentId" TEXT NOT NULL,
  "taluka" TEXT NOT NULL,
  "locality" TEXT NOT NULL,
  "submittedAt" TIMESTAMP(3) NOT NULL,
  "resolvedAt" TIMESTAMP(3),
  "status" TEXT NOT NULL,
  "resolutionText" TEXT,
  "citizenFeedback" TEXT,
  "priority" TEXT NOT NULL,
  "slaDays" INTEGER NOT NULL,
  "sensitive" BOOLEAN NOT NULL,
  "identityHiding" BOOLEAN NOT NULL,
  "resolutionActor" TEXT,
  "aiAutoClosed" BOOLEAN NOT NULL
);

CREATE TABLE "grievances" (
  "id" TEXT PRIMARY KEY,
  "categoryId" TEXT NOT NULL,
  "departmentId" TEXT NOT NULL,
  "assignee" TEXT,
  "status" "GrievanceStatus" NOT NULL DEFAULT 'RECEIVED',
  "priority" TEXT NOT NULL,
  "descriptionMasked" TEXT NOT NULL,
  "descriptionEnc" BYTEA NOT NULL,
  "language" TEXT NOT NULL,
  "taluka" TEXT NOT NULL,
  "locality" TEXT NOT NULL,
  "landmarkEnc" BYTEA,
  "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "dueAt" TIMESTAMP(3) NOT NULL,
  "sensitive" BOOLEAN NOT NULL,
  "identityHiding" BOOLEAN NOT NULL,
  "protectedFiling" BOOLEAN NOT NULL,
  "trackingCodeHash" TEXT,
  "phoneHash" TEXT,
  "complainantId" TEXT,
  "incidentId" TEXT,
  "aiSummary" TEXT,
  "sentiment" TEXT,
  "confidence" DOUBLE PRECISION,
  "gateOutcome" "GateOutcome",
  "gateReason" TEXT
);
