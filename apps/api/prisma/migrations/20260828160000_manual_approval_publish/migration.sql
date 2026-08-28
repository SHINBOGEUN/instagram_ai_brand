-- Manual-approval publishing: expand PublicationStatus + approval snapshot + audit log

ALTER TYPE "PublicationStatus" RENAME TO "PublicationStatus_old";

CREATE TYPE "PublicationStatus" AS ENUM (
  'DRAFT',
  'READY_FOR_REVIEW',
  'REJECTED',
  'APPROVED',
  'PUBLISHING',
  'PUBLISHED',
  'FAILED'
);

ALTER TABLE "Publication"
  ALTER COLUMN "status" DROP DEFAULT;

ALTER TABLE "Publication"
  ALTER COLUMN "status" TYPE "PublicationStatus"
  USING (
    CASE ("status"::text)
      WHEN 'PENDING' THEN 'DRAFT'::"PublicationStatus"
      WHEN 'PUBLISHING' THEN 'PUBLISHING'::"PublicationStatus"
      WHEN 'PUBLISHED' THEN 'PUBLISHED'::"PublicationStatus"
      WHEN 'FAILED' THEN 'FAILED'::"PublicationStatus"
      ELSE 'DRAFT'::"PublicationStatus"
    END
  );

ALTER TABLE "Publication"
  ALTER COLUMN "status" SET DEFAULT 'DRAFT'::"PublicationStatus";

DROP TYPE "PublicationStatus_old";

ALTER TABLE "Publication" ADD COLUMN IF NOT EXISTS "approvedAt" TIMESTAMP(3);
ALTER TABLE "Publication" ADD COLUMN IF NOT EXISTS "approvedBy" TEXT;
ALTER TABLE "Publication" ADD COLUMN IF NOT EXISTS "approvedContentVersion" INTEGER;
ALTER TABLE "Publication" ADD COLUMN IF NOT EXISTS "approvedFingerprint" TEXT;
ALTER TABLE "Publication" ADD COLUMN IF NOT EXISTS "approvedRenderedSnapshot" JSONB;
ALTER TABLE "Publication" ADD COLUMN IF NOT EXISTS "rejectedAt" TIMESTAMP(3);
ALTER TABLE "Publication" ADD COLUMN IF NOT EXISTS "rejectedBy" TEXT;
ALTER TABLE "Publication" ADD COLUMN IF NOT EXISTS "rejectReason" TEXT;
ALTER TABLE "Publication" ADD COLUMN IF NOT EXISTS "submittedForReviewAt" TIMESTAMP(3);

CREATE TABLE IF NOT EXISTS "PublicationAuditLog" (
  "id" TEXT NOT NULL,
  "publicationId" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "actor" TEXT NOT NULL,
  "contentVersion" INTEGER,
  "imageSnapshot" JSONB,
  "fingerprint" TEXT,
  "result" TEXT NOT NULL,
  "errorMessage" TEXT,
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PublicationAuditLog_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "PublicationAuditLog_publicationId_createdAt_idx"
  ON "PublicationAuditLog"("publicationId", "createdAt");
CREATE INDEX IF NOT EXISTS "PublicationAuditLog_action_createdAt_idx"
  ON "PublicationAuditLog"("action", "createdAt");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'PublicationAuditLog_publicationId_fkey'
  ) THEN
    ALTER TABLE "PublicationAuditLog"
      ADD CONSTRAINT "PublicationAuditLog_publicationId_fkey"
      FOREIGN KEY ("publicationId") REFERENCES "Publication"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
