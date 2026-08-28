/**
 * Phase 5 FLUX real API smoke — SINGLE_IMAGE, 1 slide, 1 generation.
 * Does NOT run automatically. Call only after FLUX_API_KEY is set and user requests it.
 *
 * Usage:
 *   IMAGE_PROVIDER=flux FLUX_API_KEY=... \
 *   npx ts-node -r tsconfig-paths/register scripts/smoke-image-flux.ts <contentId>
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

  // Must be set before configuration() reads process.env
  process.env.IMAGE_PROVIDER = 'flux';
  process.env.FLUX_MAX_RETRIES = '0';

  const contentId = process.argv[2];
  if (!contentId) {
    console.error('Usage: smoke-image-flux.ts <contentId>');
    process.exit(1);
  }

  const prisma = new PrismaClient();
  const prismaService = prisma as unknown as PrismaService;
  const config = new ConfigService(configuration());

  if (!config.get<string>('image.fluxApiKey')) {
    console.error('FLUX_API_KEY is not configured');
    process.exit(2);
  }

  const providerName = 'flux';
  const model = config.get<string>('image.fluxImageModel', 'flux-2-pro');
  const maxRetries = config.get<number>('image.fluxMaxRetries', 0);
  console.log(`Provider: ${providerName}`);
  console.log(`Model: ${model}`);
  console.log('FLUX_API_KEY: configured');
  console.log(`FLUX_MAX_RETRIES: ${maxRetries} (no automatic retry)`);
  console.log(`Content: ${contentId}`);

  const width = config.get<number>('image.fluxImageWidth') ??
    config.get<number>('image.outputWidth', 1080);
  const height = config.get<number>('image.fluxImageHeight') ??
    config.get<number>('image.outputHeight', 1080);
  const alignedW = Math.max(32, Math.round(width / 32) * 32);
  const alignedH = Math.max(32, Math.round(height / 32) * 32);
  const pixels = alignedW * alignedH;
  const mpExact = pixels / 1_048_576;
  const mpBilled = Math.ceil(mpExact);
  // Official help.bfl.ai: FLUX.2 [pro] T2I from $0.03/MP; resolution rounds UP
  const officialPricePerMp = 0.03;
  const estimatedMax =
    Math.round(officialPricePerMp * mpBilled * 1_000_000) / 1_000_000;

  console.log('--- Cost plan (official BFL pricing) ---');
  console.log(`Requested size: ${width}x${height}`);
  console.log(`API aligned size (×32): ${alignedW}x${alignedH}`);
  console.log(`Exact MP: ${mpExact.toFixed(3)} → billed MP (round up): ${mpBilled}`);
  console.log(
    `FLUX.2 [pro] T2I: from $${officialPricePerMp}/MP (docs.bfl.ai + help.bfl.ai)`,
  );
  console.log(`Estimated max cost (1 POST success): $${estimatedMax}`);
  console.log('Polling GET: not a generation charge (status check only)');
  console.log('Submit POST count target: exactly 1 (no retry)');
  console.log('----------------------------------------');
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
  const brandGuides = new BrandGuideService(prismaService);
  const brand = await brandGuides.getActive();
  const brandVisual = brandGuides.toVisualJson(brand);
  const promptBuilder = new ImagePromptBuilder();
  const { prompt, negativePrompt } = promptBuilder.build(
    (slide.visualDirection ?? {}) as never,
    brand,
    brandVisual,
  );

  console.log('--- Prompt preview (no secrets) ---');
  console.log(prompt);
  console.log('--- Negative ---');
  console.log(negativePrompt);

  let submitPostCount = 0;
  const originalFetch = global.fetch;
  global.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString();
    const method = (init?.method ?? 'GET').toUpperCase();
    if (method === 'POST' && /\/v1\/flux/.test(url)) {
      submitPostCount += 1;
      console.log(`FLUX submit POST #${submitPostCount}`);
      if (submitPostCount > 1) {
        throw new Error('Abort: more than 1 FLUX submit POST attempted');
      }
    }
    return originalFetch(input, init);
  }) as typeof fetch;

  const storage = new StorageService(config);
  const imageFactory = new ImageProviderFactory(
    config,
    new GeminiImageProvider(config),
    new OpenAiImageProvider(),
    new FluxImageProvider(config),
    new MockImageProvider(),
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

  console.log(
    'Calling FLUX via ImagePipelineService.generateAll (1 slide, force)...',
  );
  const started = Date.now();
  const result = await pipeline.generateAll(contentId, true);
  console.log(`Pipeline status: ${result.imagePipelineStatus}`);
  console.log(`Elapsed ms: ${Date.now() - started}`);
  console.log(`FLUX submit POST count: ${submitPostCount}`);
  global.fetch = originalFetch;

  const usageLog = await prisma.aIUsageLog.findFirst({
    where: {
      refType: 'ContentSlide',
      refId: slide.id,
      operation: 'CONTENT_IMAGE_GENERATION',
      provider: 'flux',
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
        estimatedCost: usageLog.estimatedCost,
        executionMs: usageLog.executionMs,
        refType: usageLog.refType,
        refId: usageLog.refId,
      }),
    );
  }

  for (const img of result.slides[0]?.images ?? []) {
    if (!img.isLatest) continue;
    console.log(
      `${img.assetRole}: ${img.status} ${img.width}x${img.height} parent=${img.parentImageId ?? 'null'} path=${img.storagePath}`,
    );
  }

  await prisma.$disconnect();
  console.log('FLUX_SMOKE_OK');
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
