-- Phase 10: final preview + publish confirmation token hash
ALTER TABLE "Publication" ADD COLUMN IF NOT EXISTS "finalPreviewSnapshot" JSONB;
ALTER TABLE "Publication" ADD COLUMN IF NOT EXISTS "publishConfirmHash" TEXT;
ALTER TABLE "Publication" ADD COLUMN IF NOT EXISTS "publishConfirmExpiresAt" TIMESTAMP(3);
