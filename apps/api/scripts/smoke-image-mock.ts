/**
 * Phase 5 DB smoke test with IMAGE_PROVIDER=mock (no external API).
 * Usage: npx ts-node -r tsconfig-paths/register scripts/smoke-image-mock.ts
 */
import {
  ContentStatus,
  ContentType,
  ImageAssetRole,
  ImageAssetStatus,
  ImagePipelineStatus,
  AnalysisStatus,
  SlideClaimLevel,
} from '@prisma/client';
import { PrismaClient } from '@prisma/client';
import { ConfigService } from '@nestjs/config';
import configuration from '../src/config/configuration';
import { ImagePipelineService } from '../src/modules/image/image-pipeline.service';
import { ImagePromptBuilder } from '../src/modules/image/image-prompt.builder';
import { ImageRenderService } from '../src/modules/image/image-render.service';
import { BrandGuideService } from '../src/modules/content/brand-guide.service';
import { AiUsageService } from '../src/ai/usage/ai-usage.service';
import { StorageService } from '../src/storage/storage.service';
import { MockImageProvider } from '../src/providers/image/mock-image.provider';
import { PrismaService } from '../src/prisma/prisma.service';

async function main() {
  const prisma = new PrismaClient();
  const prismaService = prisma as unknown as PrismaService;
  const config = new ConfigService(configuration());

  const storage = new StorageService(config);
  const imageFactory = { getProvider: () => new MockImageProvider() };
  const brandGuides = new BrandGuideService(prismaService);
  const usage = new AiUsageService(prismaService, config);
  const pipeline = new ImagePipelineService(
    prismaService,
    config,
    storage,
    imageFactory as never,
    new ImagePromptBuilder(),
    new ImageRenderService(config),
    brandGuides,
    usage,
  );

  const source = await prisma.newsSource.create({
    data: { name: 'Smoke Source', type: 'MANUAL' },
  });
  const news = await prisma.news.create({
    data: {
      title: 'Smoke test news',
      sourceId: source.id,
      status: 'COLLECTED',
    },
  });
  const analysis = await prisma.newsAnalysis.create({
    data: {
      newsId: news.id,
      version: 1,
      isLatest: true,
      status: AnalysisStatus.SUCCEEDED,
      summary: 'test',
    },
  });
  const brand = await prisma.brandGuide.findFirst({ where: { isDefault: true } });
  const content = await prisma.content.create({
    data: {
      type: ContentType.SINGLE_IMAGE,
      status: ContentStatus.GENERATED,
      version: 1,
      isLatest: true,
      newsId: news.id,
      newsAnalysisId: analysis.id,
      brandGuideId: brand?.id,
      imagePipelineStatus: ImagePipelineStatus.NOT_STARTED,
      slides: {
        create: [
          {
            order: 1,
            role: 'HOOK',
            headline: '한글 헤드라인 테스트',
            subheadline: '부제목',
            body: '본문',
            keyPoint: '핵심 포인트',
            claimLevel: SlideClaimLevel.FACT,
            visualDirection: {
              visualStyle: 'editorial',
              composition: 'center',
              subject: 'abstract city',
              background: 'gradient',
              textPlacement: 'bottom',
              mood: 'calm',
              avoidEmbeddedText: true,
            },
          },
        ],
      },
    },
    include: { slides: true },
  });

  console.log('Content created:', content.id);

  const result = await pipeline.generateAll(content.id);
  const slide = result.slides[0];
  const images = slide.images ?? [];
  const original = images.find((i) => i.assetRole === ImageAssetRole.ORIGINAL);
  const rendered = images.find((i) => i.assetRole === ImageAssetRole.RENDERED);

  console.log('Pipeline status:', result.imagePipelineStatus);
  console.log('ORIGINAL:', original?.status, original?.storagePath, original?.width);
  console.log('RENDERED:', rendered?.status, rendered?.storagePath, rendered?.width);

  if (
    original?.status !== ImageAssetStatus.SUCCEEDED ||
    rendered?.status !== ImageAssetStatus.SUCCEEDED
  ) {
    throw new Error('Smoke test failed: image status not SUCCEEDED');
  }

  // Regenerate with force - check versioning
  const beforeIds = images.map((i) => i.id);
  await pipeline.generateSlide(content.id, slide.id, true);
  const after = await prisma.contentImage.findMany({
    where: { slideId: slide.id },
    orderBy: { createdAt: 'asc' },
  });
  const latestOriginal = after.filter(
    (i) => i.assetRole === ImageAssetRole.ORIGINAL && i.isLatest,
  );
  const oldOriginal = after.filter(
    (i) => i.assetRole === ImageAssetRole.ORIGINAL && !i.isLatest,
  );
  console.log('After regenerate: latest ORIGINAL count', latestOriginal.length);
  console.log('Old ORIGINAL preserved:', oldOriginal.length >= 1);

  await prisma.$disconnect();
  console.log('SMOKE_OK');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
