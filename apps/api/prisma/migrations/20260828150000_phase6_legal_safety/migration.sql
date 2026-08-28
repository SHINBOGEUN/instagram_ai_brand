-- Legal/Safety: operator policy metadata + preserve Content/Images when News is deleted
ALTER TABLE "NewsSource" ADD COLUMN IF NOT EXISTS "policyNote" TEXT;
ALTER TABLE "NewsSource" ADD COLUMN IF NOT EXISTS "termsUrl" TEXT;
ALTER TABLE "NewsSource" ADD COLUMN IF NOT EXISTS "attributionRequired" BOOLEAN NOT NULL DEFAULT true;

-- Drop restrictive FKs and recreate with ON DELETE SET NULL so generated assets survive News deletion
ALTER TABLE "Content" DROP CONSTRAINT IF EXISTS "Content_newsId_fkey";
ALTER TABLE "Content" DROP CONSTRAINT IF EXISTS "Content_newsAnalysisId_fkey";

ALTER TABLE "Content"
  ADD CONSTRAINT "Content_newsId_fkey"
  FOREIGN KEY ("newsId") REFERENCES "News"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Content"
  ADD CONSTRAINT "Content_newsAnalysisId_fkey"
  FOREIGN KEY ("newsAnalysisId") REFERENCES "NewsAnalysis"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
