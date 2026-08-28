/**
 * Phase 5 Gemini real API smoke — SINGLE_IMAGE, 1 slide, 1 API call.
 * Usage: npx ts-node -r tsconfig-paths/register scripts/smoke-image-gemini.ts <contentId>
 */
import { config as loadEnv } from 'dotenv';
import { resolve } from 'path';
import { PrismaClient } from '@prisma/client';
import { ConfigService } from '@nestjs/config';
import configuration from '../src/config/configuration';
import { ImagePipelineService } from '../src/modules/image/image-pipeline.service';
import { ImagePromptBuilder } from '../src/modules/image/image-prompt.builder';
import { ImageRenderService } from '../src/modules/image/image-render.service';
import { BrandGuideService } from '../src/modules/content/brand-guide.service';
import { AiUsageService } from '../src/ai/usage/ai-usage.service';
import { StorageService } from '../src/storage/storage.service';
import { ImageProviderFactory } from '../src/providers/image/image-provider.factory';
import { GeminiImageProvider } from '../src/providers/image/gemini-image.provider';
import { OpenAiImageProvider } from '../src/providers/image/openai-image.provider';
import { FluxImageProvider } from '../src/providers/image/flux-image.provider';
import { MockImageProvider } from '../src/providers/image/mock-image.provider';
import { PrismaService } from '../src/prisma/prisma.service';

async function main() {
  loadEnv({ path: resolve(__dirname, '../../../.env') });

  const contentId = process.argv[2];
  if (!contentId) {
    console.error('Usage: smoke-image-gemini.ts <contentId>');
    process.exit(1);
  }

  const prisma = new PrismaClient();
  const prismaService = prisma as unknown as PrismaService;
  const config = new ConfigService(configuration());

  const apiKey = config.get<string>('image.googleApiKey');
  if (!apiKey) {
    console.error('GOOGLE_AI_API_KEY is not configured');
    process.exit(2);
  }

  const providerName = config.get<string>('image.provider', 'gemini');
  const model = config.get<string>('image.model', 'gemini-3.1-flash-image');
  console.log(`Provider: ${providerName}`);
  console.log(`Model: ${model}`);
  console.log(`GOOGLE_AI_API_KEY: configured`);
  console.log(`Content: ${contentId}`);

  const content = await prisma.content.findUnique({
    where: { id: contentId },
    include: { slides: { orderBy: { order: 'asc' } } },
  });
  if (!content) {
    console.error('Content not found');
    process.exit(3);
  }
  if (content.slides.length !== 1) {
    console.error(`Expected 1 slide, found ${content.slides.length}`);
    process.exit(4);
  }

  const slide = content.slides[0];
  const visual = (slide.visualDirection ?? {}) as Record<string, unknown>;
  const brandGuides = new BrandGuideService(prismaService);
  const brand = await brandGuides.getActive();
  const brandVisual = brandGuides.toVisualJson(brand);
  const promptBuilder = new ImagePromptBuilder();
  const { prompt, negativePrompt } = promptBuilder.build(
    visual as never,
    brand,
    brandVisual,
  );

  console.log('--- Prompt preview (no secrets) ---');
  console.log(prompt);
  console.log('--- Negative ---');
  console.log(negativePrompt);
  const hasEmbeddedTextBan =
    prompt.includes('No text') &&
        prompt.includes('No captions') &&
        !prompt.includes(slide.headline ?? '');
  console.log(`Prompt excludes slide headline: ${hasEmbeddedTextBan}`);

  const storage = new StorageService(config);
  const gemini = new GeminiImageProvider(config);
  const openai = new OpenAiImageProvider();
  const flux = new FluxImageProvider(config);
  const mock = new MockImageProvider();
  const imageFactory = new ImageProviderFactory(
    config,
    gemini,
    openai,
    flux,
    mock,
  );
  const usage = new AiUsageService(prismaService, config);
  const pipeline = new ImagePipelineService(
    prismaService,
    config,
    storage,
    imageFactory,
    promptBuilder,
    new ImageRenderService(config),
    brandGuides,
    usage,
  );

  console.log('Calling Gemini via ImagePipelineService.generateAll (1 slide)...');
  const started = Date.now();
  const result = await pipeline.generateAll(contentId, true);
  const elapsed = Date.now() - started;

  console.log(`Pipeline status: ${result.imagePipelineStatus}`);
  console.log(`Elapsed ms: ${elapsed}`);

  const usageLog = await prisma.aIUsageLog.findFirst({
    where: {
      refType: 'ContentSlide',
      refId: slide.id,
      operation: 'CONTENT_IMAGE_GENERATION',
    },
    orderBy: { createdAt: 'desc' },
  });

  if (usageLog) {
    console.log(
      JSON.stringify({
        provider: usageLog.provider,
        model: usageLog.model,
        operation: usageLog.operation,
        imageCount: usageLog.imageCount,
        outputTokens: usageLog.outputTokens,
        estimatedCost: usageLog.estimatedCost,
        executionMs: usageLog.executionMs,
        refType: usageLog.refType,
        refId: usageLog.refId,
      }),
    );
  }

  const images = result.slides[0]?.images ?? [];
  for (const img of images) {
    if (!img.isLatest) continue;
    console.log(
      `${img.assetRole}: ${img.status} ${img.width}x${img.height} parent=${img.parentImageId ?? 'null'} path=${img.storagePath}`,
    );
  }

  await prisma.$disconnect();
  console.log('GEMINI_SMOKE_OK');
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
