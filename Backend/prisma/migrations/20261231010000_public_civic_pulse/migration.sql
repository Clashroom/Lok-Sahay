-- CreateTable
CREATE TABLE "public_advisories" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "locality" TEXT NOT NULL,
    "department" TEXT NOT NULL,
    "severity" TEXT NOT NULL DEFAULT 'MEDIUM',
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "approvedBy" TEXT,
    "expectedRestorationAt" TIMESTAMP(3),
    "publishedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "public_advisories_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "public_advisories_status_severity_publishedAt_idx" ON "public_advisories"("status", "severity", "publishedAt");

-- CreateIndex
CREATE INDEX "public_advisories_expiresAt_idx" ON "public_advisories"("expiresAt");
