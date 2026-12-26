-- CreateTable
CREATE TABLE "notifications" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "action" TEXT NOT NULL,
    "grievanceId" TEXT,
    "callbackId" TEXT,
    "departmentId" TEXT,
    "dedupeKey" TEXT,
    "delivery" TEXT NOT NULL DEFAULT 'pending',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextAttempt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "attemptId" TEXT,

    CHECK (num_nonnulls("grievanceId", "callbackId") = 1),
    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notification_reads" (
    "notificationId" TEXT NOT NULL,
    "viewer" TEXT NOT NULL,

    CONSTRAINT "notification_reads_pkey" PRIMARY KEY ("notificationId","viewer")
);

-- CreateIndex
CREATE UNIQUE INDEX "notifications_dedupeKey_key" ON "notifications"("dedupeKey");

-- CreateIndex
CREATE INDEX "notifications_delivery_nextAttempt_idx" ON "notifications"("delivery", "nextAttempt");

-- CreateIndex
CREATE INDEX "notifications_departmentId_createdAt_idx" ON "notifications"("departmentId", "createdAt");

-- CreateIndex
CREATE INDEX "notifications_grievanceId_idx" ON "notifications"("grievanceId");

-- CreateIndex
CREATE INDEX "notifications_createdAt_id_idx" ON "notifications"("createdAt", "id");

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_grievanceId_fkey" FOREIGN KEY ("grievanceId") REFERENCES "grievances"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_callbackId_fkey" FOREIGN KEY ("callbackId") REFERENCES "callbacks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification_reads" ADD CONSTRAINT "notification_reads_notificationId_fkey" FOREIGN KEY ("notificationId") REFERENCES "notifications"("id") ON DELETE CASCADE ON UPDATE CASCADE;
