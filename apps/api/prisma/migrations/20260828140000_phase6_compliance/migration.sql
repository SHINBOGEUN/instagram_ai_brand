-- Phase 6 compliance: provenance ids + discovery role + conservative storage metadata
ALTER TABLE "NewsSource" ADD COLUMN IF NOT EXISTS "ingestRole" TEXT NOT NULL DEFAULT 'PUBLISHER';

ALTER TABLE "News" ADD COLUMN IF NOT EXISTS "canonicalUrl" TEXT;
ALTER TABLE "News" ADD COLUMN IF NOT EXISTS "externalId" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "News_canonicalUrl_key" ON "News"("canonicalUrl");
CREATE INDEX IF NOT EXISTS "News_externalId_idx" ON "News"("externalId");
