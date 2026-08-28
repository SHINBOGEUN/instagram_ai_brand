-- Phase 5: Image pipeline fields and ContentImage versioning

-- CreateEnum
CREATE TYPE "ImageAssetRole" AS ENUM ('ORIGINAL', 'RENDERED');
CREATE TYPE "ImageAssetStatus" AS ENUM ('PENDING', 'GENERATING', 'SUCCEEDED', 'FAILED');
CREATE TYPE "ImagePipelineStatus" AS ENUM ('NOT_STARTED', 'GENERATING', 'PARTIAL', 'READY', 'FAILED');

-- AlterTable Content
ALTER TABLE "Content" ADD COLUMN "imagePipelineStatus" "ImagePipelineStatus" NOT NULL DEFAULT 'NOT_STARTED';
ALTER TABLE "Content" ADD COLUMN "imageEstimatedCost" DOUBLE PRECISION;
ALTER TABLE "Content" ADD COLUMN "imageProvider" TEXT;
ALTER TABLE "Content" ADD COLUMN "imageModel" TEXT;

-- AlterTable ContentImage
ALTER TABLE "ContentImage" ADD COLUMN "assetRole" "ImageAssetRole" NOT NULL DEFAULT 'ORIGINAL';
ALTER TABLE "ContentImage" ADD COLUMN "status" "ImageAssetStatus" NOT NULL DEFAULT 'PENDING';
ALTER TABLE "ContentImage" ADD COLUMN "parentImageId" TEXT;
ALTER TABLE "ContentImage" ADD COLUMN "width" INTEGER;
ALTER TABLE "ContentImage" ADD COLUMN "height" INTEGER;
ALTER TABLE "ContentImage" ADD COLUMN "generationFingerprint" TEXT;
ALTER TABLE "ContentImage" ADD COLUMN "isLatest" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "ContentImage" ADD COLUMN "errorMessage" TEXT;

-- Drop existing FK to allow CASCADE on slide delete
ALTER TABLE "ContentImage" DROP CONSTRAINT IF EXISTS "ContentImage_slideId_fkey";
ALTER TABLE "ContentImage" ADD CONSTRAINT "ContentImage_slideId_fkey"
  FOREIGN KEY ("slideId") REFERENCES "ContentSlide"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ContentImage" ADD CONSTRAINT "ContentImage_parentImageId_fkey"
  FOREIGN KEY ("parentImageId") REFERENCES "ContentImage"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Indexes
CREATE INDEX "ContentImage_contentId_assetRole_isLatest_idx" ON "ContentImage"("contentId", "assetRole", "isLatest");
CREATE INDEX "ContentImage_slideId_assetRole_isLatest_idx" ON "ContentImage"("slideId", "assetRole", "isLatest");
CREATE INDEX "ContentImage_generationFingerprint_idx" ON "ContentImage"("generationFingerprint");

-- Partial unique: only one latest image per slide + asset role
CREATE UNIQUE INDEX "ContentImage_slide_asset_latest_unique"
  ON "ContentImage" ("slideId", "assetRole")
  WHERE "isLatest" = true AND "slideId" IS NOT NULL;
