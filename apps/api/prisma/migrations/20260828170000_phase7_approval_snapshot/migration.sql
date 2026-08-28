-- Phase 7: full approval snapshot JSON
ALTER TABLE "Publication" ADD COLUMN IF NOT EXISTS "approvedSnapshot" JSONB;
