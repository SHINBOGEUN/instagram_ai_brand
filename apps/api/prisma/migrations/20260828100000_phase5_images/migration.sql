-- CreateEnum
CREATE TYPE "ImageAssetRole" AS ENUM ('BACKGROUND', 'RENDERED');

-- CreateEnum
CREATE TYPE "ImagePipelineStatus" AS ENUM ('NOT_STARTED', 'GENERATING', 'GENERATED', 'RENDERING', 'RENDERED', 'FAILED');

-- AlterTable
ALTER TABLE "Content" ADD COLUMN "imagePipelineStatus" "ImagePipelineStatus" NOT NULL DEFAULT 'NOT_STARTED';

-- AlterTable
ALTER TABLE "ContentImage" ADD COLUMN "role" "ImageAssetRole" NOT NULL DEFAULT 'BACKGROUND',
ADD COLUMN "version" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN "isLatest" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "pipelineStatus" "ImagePipelineStatus";

-- CreateIndex
CREATE INDEX "ContentImage_contentId_role_isLatest_idx" ON "ContentImage"("contentId", "role", "isLatest");

-- CreateIndex
CREATE INDEX "ContentImage_contentId_slideId_role_isLatest_idx" ON "ContentImage"("contentId", "slideId", "role", "isLatest");
