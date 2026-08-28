-- Phase 9: ops audit log for pipeline events (no secrets)
CREATE TABLE "OpsAuditLog" (
    "id" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "actor" TEXT NOT NULL DEFAULT 'system',
    "targetType" TEXT,
    "targetId" TEXT,
    "result" TEXT NOT NULL,
    "errorCode" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OpsAuditLog_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "OpsAuditLog_action_createdAt_idx" ON "OpsAuditLog"("action", "createdAt");
CREATE INDEX "OpsAuditLog_targetType_targetId_idx" ON "OpsAuditLog"("targetType", "targetId");
