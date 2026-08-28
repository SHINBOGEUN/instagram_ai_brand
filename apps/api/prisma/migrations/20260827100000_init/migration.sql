-- CreateEnum
CREATE TYPE "ContentType" AS ENUM ('SINGLE_IMAGE', 'CAROUSEL', 'REEL', 'STORY');

-- CreateEnum
CREATE TYPE "ContentStatus" AS ENUM ('DRAFT', 'GENERATING', 'GENERATED', 'EDITED', 'REVIEW', 'APPROVED', 'REJECTED', 'SCHEDULED', 'PUBLISHED', 'FAILED');

-- CreateEnum
CREATE TYPE "SlideClaimLevel" AS ENUM ('FACT', 'INFERENCE', 'MIXED', 'NONE');

-- CreateEnum
CREATE TYPE "NewsStatus" AS ENUM ('COLLECTED', 'DEDUPED', 'ANALYZED', 'REJECTED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "ImageSourceType" AS ENUM ('ARTICLE', 'AI', 'UPLOAD');

-- CreateEnum
CREATE TYPE "CopyrightStatus" AS ENUM ('UNKNOWN', 'CLEARED', 'RESTRICTED', 'FORBIDDEN');

-- CreateEnum
CREATE TYPE "InstagramAccountStatus" AS ENUM ('ACTIVE', 'DISCONNECTED', 'EXPIRED', 'ERROR');

-- CreateEnum
CREATE TYPE "PublicationStatus" AS ENUM ('PENDING', 'PUBLISHING', 'PUBLISHED', 'FAILED');

-- CreateEnum
CREATE TYPE "AnalysisStatus" AS ENUM ('PENDING', 'RUNNING', 'SUCCEEDED', 'FAILED');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT,
    "passwordHash" TEXT,
    "role" TEXT NOT NULL DEFAULT 'ADMIN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NewsSource" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'MANUAL',
    "baseUrl" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NewsSource_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "News" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "content" TEXT,
    "sourceUrl" TEXT,
    "author" TEXT,
    "publishedAt" TIMESTAMP(3),
    "category" TEXT,
    "language" TEXT NOT NULL DEFAULT 'ko',
    "imageUrl" TEXT,
    "status" "NewsStatus" NOT NULL DEFAULT 'COLLECTED',
    "collectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "sourceId" TEXT NOT NULL,
    "topicId" TEXT,

    CONSTRAINT "News_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NewsTopic" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT,
    "canonicalKey" TEXT,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NewsTopic_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NewsAnalysis" (
    "id" TEXT NOT NULL,
    "newsId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "isLatest" BOOLEAN NOT NULL DEFAULT false,
    "status" "AnalysisStatus" NOT NULL DEFAULT 'PENDING',
    "summary" TEXT,
    "event" TEXT,
    "whyItMatters" TEXT,
    "background" TEXT,
    "keyFacts" JSONB,
    "facts" JSONB,
    "inferences" JSONB,
    "uncertainties" JSONB,
    "affectedEntities" JSONB,
    "impact" JSONB,
    "keywords" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "importanceScore" DOUBLE PRECISION,
    "scoreBreakdown" JSONB,
    "sourceReliability" DOUBLE PRECISION,
    "provider" TEXT,
    "model" TEXT,
    "promptKey" TEXT,
    "promptVersion" INTEGER,
    "contentFingerprint" TEXT,
    "analyzedAt" TIMESTAMP(3),
    "errorMessage" TEXT,
    "usageLogId" TEXT,
    "rawResponse" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NewsAnalysis_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BrandGuide" (
    "id" TEXT NOT NULL,
    "brandName" TEXT NOT NULL,
    "brandDescription" TEXT,
    "targetAudience" TEXT,
    "primaryColor" TEXT,
    "secondaryColor" TEXT,
    "accentColor" TEXT,
    "fontFamily" TEXT,
    "headlineStyle" JSONB,
    "bodyStyle" JSONB,
    "imageStyle" JSONB,
    "iconStyle" JSONB,
    "carouselStyle" JSONB,
    "thumbnailStyle" JSONB,
    "captionStyle" JSONB,
    "hashtagStyle" JSONB,
    "toneOfVoice" TEXT,
    "prohibitedExpressions" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "preferredExpressions" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "emojiPolicy" JSONB,
    "hashtagPolicy" JSONB,
    "ctaStyle" TEXT,
    "contentRules" TEXT,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BrandGuide_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Content" (
    "id" TEXT NOT NULL,
    "type" "ContentType" NOT NULL DEFAULT 'SINGLE_IMAGE',
    "status" "ContentStatus" NOT NULL DEFAULT 'DRAFT',
    "version" INTEGER NOT NULL DEFAULT 1,
    "isLatest" BOOLEAN NOT NULL DEFAULT false,
    "title" TEXT,
    "hook" TEXT,
    "angle" TEXT,
    "cta" TEXT,
    "caption" TEXT,
    "hashtags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "sourceName" TEXT,
    "sourceUrl" TEXT,
    "attributionRequired" BOOLEAN NOT NULL DEFAULT true,
    "attributionText" TEXT,
    "planJson" JSONB,
    "generationFingerprint" TEXT,
    "provider" TEXT,
    "model" TEXT,
    "promptKeyPlan" TEXT,
    "promptVersionPlan" INTEGER,
    "promptKeyWrite" TEXT,
    "promptVersionWrite" INTEGER,
    "totalEstimatedCost" DOUBLE PRECISION,
    "usageLogIds" JSONB,
    "editedByHuman" BOOLEAN NOT NULL DEFAULT false,
    "qualityReport" JSONB,
    "errorMessage" TEXT,
    "newsId" TEXT,
    "newsAnalysisId" TEXT,
    "topicId" TEXT,
    "brandGuideId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Content_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContentSlide" (
    "id" TEXT NOT NULL,
    "contentId" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "role" TEXT NOT NULL,
    "headline" TEXT,
    "subheadline" TEXT,
    "body" TEXT,
    "keyPoint" TEXT,
    "overlayText" TEXT,
    "claimLevel" "SlideClaimLevel" NOT NULL DEFAULT 'NONE',
    "showEvidence" BOOLEAN NOT NULL DEFAULT false,
    "evidenceNote" TEXT,
    "visualDirection" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ContentSlide_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContentImage" (
    "id" TEXT NOT NULL,
    "contentId" TEXT NOT NULL,
    "slideId" TEXT,
    "sourceType" "ImageSourceType" NOT NULL DEFAULT 'AI',
    "storagePath" TEXT,
    "publicUrl" TEXT,
    "prompt" TEXT,
    "provider" TEXT,
    "model" TEXT,
    "imageSource" TEXT,
    "sourceUrl" TEXT,
    "license" TEXT,
    "copyrightStatus" "CopyrightStatus" NOT NULL DEFAULT 'UNKNOWN',
    "attributionRequired" BOOLEAN NOT NULL DEFAULT false,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ContentImage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContentStatusHistory" (
    "id" TEXT NOT NULL,
    "contentId" TEXT NOT NULL,
    "fromStatus" "ContentStatus",
    "toStatus" "ContentStatus" NOT NULL,
    "reason" TEXT,
    "actorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ContentStatusHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PromptTemplate" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "name" TEXT,
    "template" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT false,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PromptTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InstagramAccount" (
    "id" TEXT NOT NULL,
    "accountName" TEXT NOT NULL,
    "instagramUserId" TEXT,
    "tokenEncrypted" TEXT,
    "tokenExpiresAt" TIMESTAMP(3),
    "status" "InstagramAccountStatus" NOT NULL DEFAULT 'DISCONNECTED',
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InstagramAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Publication" (
    "id" TEXT NOT NULL,
    "contentId" TEXT NOT NULL,
    "instagramAccountId" TEXT,
    "igContainerId" TEXT,
    "igMediaId" TEXT,
    "status" "PublicationStatus" NOT NULL DEFAULT 'PENDING',
    "publishedAt" TIMESTAMP(3),
    "errorMessage" TEXT,
    "rawResponse" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Publication_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PublicationInsight" (
    "id" TEXT NOT NULL,
    "publicationId" TEXT NOT NULL,
    "impressions" INTEGER,
    "reach" INTEGER,
    "likes" INTEGER,
    "comments" INTEGER,
    "shares" INTEGER,
    "saves" INTEGER,
    "engagementRate" DOUBLE PRECISION,
    "rawPayload" JSONB,
    "fetchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PublicationInsight_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AIUsageLog" (
    "id" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "operation" TEXT NOT NULL,
    "inputTokens" INTEGER,
    "outputTokens" INTEGER,
    "imageCount" INTEGER,
    "estimatedCost" DOUBLE PRECISION,
    "executionMs" INTEGER,
    "totalTokens" INTEGER,
    "refType" TEXT,
    "refId" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AIUsageLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SystemSetting" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SystemSetting_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "News_sourceUrl_key" ON "News"("sourceUrl");

-- CreateIndex
CREATE INDEX "News_status_idx" ON "News"("status");

-- CreateIndex
CREATE INDEX "News_topicId_idx" ON "News"("topicId");

-- CreateIndex
CREATE INDEX "News_sourceId_idx" ON "News"("sourceId");

-- CreateIndex
CREATE INDEX "News_collectedAt_idx" ON "News"("collectedAt");

-- CreateIndex
CREATE INDEX "NewsAnalysis_newsId_isLatest_idx" ON "NewsAnalysis"("newsId", "isLatest");

-- CreateIndex
CREATE INDEX "NewsAnalysis_newsId_status_idx" ON "NewsAnalysis"("newsId", "status");

-- CreateIndex
CREATE INDEX "NewsAnalysis_contentFingerprint_idx" ON "NewsAnalysis"("contentFingerprint");

-- CreateIndex
CREATE UNIQUE INDEX "NewsAnalysis_newsId_version_key" ON "NewsAnalysis"("newsId", "version");

-- CreateIndex
CREATE INDEX "Content_status_idx" ON "Content"("status");

-- CreateIndex
CREATE INDEX "Content_newsId_isLatest_idx" ON "Content"("newsId", "isLatest");

-- CreateIndex
CREATE INDEX "Content_generationFingerprint_idx" ON "Content"("generationFingerprint");

-- CreateIndex
CREATE INDEX "Content_newsAnalysisId_idx" ON "Content"("newsAnalysisId");

-- CreateIndex
CREATE UNIQUE INDEX "Content_newsId_version_key" ON "Content"("newsId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "ContentSlide_contentId_order_key" ON "ContentSlide"("contentId", "order");

-- CreateIndex
CREATE INDEX "PromptTemplate_key_isActive_idx" ON "PromptTemplate"("key", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "PromptTemplate_key_version_key" ON "PromptTemplate"("key", "version");

-- CreateIndex
CREATE UNIQUE INDEX "Publication_contentId_key" ON "Publication"("contentId");

-- CreateIndex
CREATE INDEX "PublicationInsight_publicationId_idx" ON "PublicationInsight"("publicationId");

-- CreateIndex
CREATE INDEX "AIUsageLog_provider_createdAt_idx" ON "AIUsageLog"("provider", "createdAt");

-- CreateIndex
CREATE INDEX "AIUsageLog_operation_createdAt_idx" ON "AIUsageLog"("operation", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "SystemSetting_key_key" ON "SystemSetting"("key");

-- AddForeignKey
ALTER TABLE "News" ADD CONSTRAINT "News_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "NewsSource"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "News" ADD CONSTRAINT "News_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "NewsTopic"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NewsAnalysis" ADD CONSTRAINT "NewsAnalysis_newsId_fkey" FOREIGN KEY ("newsId") REFERENCES "News"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Content" ADD CONSTRAINT "Content_newsId_fkey" FOREIGN KEY ("newsId") REFERENCES "News"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Content" ADD CONSTRAINT "Content_newsAnalysisId_fkey" FOREIGN KEY ("newsAnalysisId") REFERENCES "NewsAnalysis"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Content" ADD CONSTRAINT "Content_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "NewsTopic"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Content" ADD CONSTRAINT "Content_brandGuideId_fkey" FOREIGN KEY ("brandGuideId") REFERENCES "BrandGuide"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContentSlide" ADD CONSTRAINT "ContentSlide_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "Content"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContentImage" ADD CONSTRAINT "ContentImage_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "Content"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContentImage" ADD CONSTRAINT "ContentImage_slideId_fkey" FOREIGN KEY ("slideId") REFERENCES "ContentSlide"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContentStatusHistory" ADD CONSTRAINT "ContentStatusHistory_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "Content"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContentStatusHistory" ADD CONSTRAINT "ContentStatusHistory_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Publication" ADD CONSTRAINT "Publication_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "Content"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Publication" ADD CONSTRAINT "Publication_instagramAccountId_fkey" FOREIGN KEY ("instagramAccountId") REFERENCES "InstagramAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PublicationInsight" ADD CONSTRAINT "PublicationInsight_publicationId_fkey" FOREIGN KEY ("publicationId") REFERENCES "Publication"("id") ON DELETE CASCADE ON UPDATE CASCADE;

