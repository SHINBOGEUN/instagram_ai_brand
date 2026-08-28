import { ConfigService } from '@nestjs/config';
import {
  ContentStatus,
  ImageAssetRole,
  ImageAssetStatus,
  ImagePipelineStatus,
} from '@prisma/client';
import { AiUsageService } from '../../ai/usage/ai-usage.service';
import { PartialFailMockImageProvider } from '../../providers/image/partial-fail-mock-image.provider';
import { PrismaService } from '../../prisma/prisma.service';
import { StorageService } from '../../storage/storage.service';
import { BrandGuideService } from '../content/brand-guide.service';
import { ImagePipelineService } from './image-pipeline.service';
import { ImagePromptBuilder } from './image-prompt.builder';
import { ImageRenderService } from './image-render.service';

function createPipeline(
  imageFactory: { getProvider: () => unknown },
  prisma: PrismaService,
  storage: StorageService,
) {
  const config = {
    get: jest.fn((key: string, def?: unknown) => {
      const map: Record<string, unknown> = {
        'image.provider': 'mock',
        'image.model': 'mock-image',
        'image.outputWidth': 1080,
        'image.outputHeight': 1080,
        'image.generationConcurrency': 2,
      };
      return map[key] ?? def;
    }),
  } as unknown as ConfigService;

  const brandGuides = {
    getActive: jest.fn().mockResolvedValue({
      brandName: 'B',
      primaryColor: '#111',
      accentColor: '#eee',
      secondaryColor: '#222',
      fontFamily: 'sans',
    }),
    getOne: jest.fn(),
    toVisualJson: jest.fn(() => ({ primaryColor: '#111' })),
  } as unknown as BrandGuideService;

  const usage = {
    recordImage: jest.fn(async () => ({ id: 'log1' })),
    sumImageCostsForContent: jest.fn(async () => 0.01),
  } as unknown as AiUsageService;

  return new ImagePipelineService(
    prisma,
    config,
    storage,
    imageFactory as never,
    new ImagePromptBuilder(),
    new ImageRenderService(config),
    brandGuides,
    usage,
  );
}

describe('ImagePipelineService status', () => {
  const prisma = {
    content: { findUnique: jest.fn(), update: jest.fn() },
    contentSlide: { findMany: jest.fn(), findFirst: jest.fn(), findUnique: jest.fn() },
    contentImage: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    $transaction: jest.fn((fn) => fn(prisma)),
  } as unknown as PrismaService;

  const storage = {
    buildImageRelativePath: jest.fn(() => 'images/c1/s1/original_1.png'),
    saveBuffer: jest.fn(async () => ({
      storagePath: 'images/c1/s1/original_1.png',
      publicUrl: 'http://localhost/assets/images/c1/s1/original_1.png',
    })),
    readBuffer: jest.fn(async () =>
      Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
        'base64',
      ),
    ),
  } as unknown as StorageService;

  const imageFactory = {
    getProvider: jest.fn(() => new PartialFailMockImageProvider(3)),
  };

  const pipeline = createPipeline(imageFactory, prisma, storage);

  const visual = {
    visualStyle: 'ed',
    composition: 'c',
    subject: 's',
    background: 'b',
    textPlacement: 'bottom',
    mood: 'm',
    avoidEmbeddedText: true,
  };

  beforeEach(() => {
    jest.clearAllMocks();
    (prisma.content.findUnique as jest.Mock).mockResolvedValue({
      id: 'c1',
      status: ContentStatus.GENERATED,
      imagePipelineStatus: ImagePipelineStatus.NOT_STARTED,
      brandGuideId: null,
      attributionText: 'src',
      sourceName: 'News',
    });
    (prisma.contentSlide.findMany as jest.Mock).mockResolvedValue([
      { id: 's1', order: 1, visualDirection: visual },
      { id: 's2', order: 2, visualDirection: visual },
      { id: 's3', order: 3, visualDirection: visual },
      { id: 's4', order: 4, visualDirection: visual },
    ]);
    (prisma.contentSlide.findFirst as jest.Mock).mockImplementation(
      async ({ where }: { where: { id: string; contentId?: string } }) => ({
        id: where.id,
        headline: 'H',
        subheadline: null,
        body: 'B',
        keyPoint: null,
        visualDirection: visual,
      }),
    );
    (prisma.contentSlide.findUnique as jest.Mock).mockImplementation(
      async ({ where }: { where: { id: string } }) => ({
        id: where.id,
        headline: 'H',
        subheadline: null,
        body: 'B',
        keyPoint: null,
        visualDirection: visual,
      }),
    );
    (prisma.contentImage.findFirst as jest.Mock).mockResolvedValue(null);
    (prisma.contentImage.findUnique as jest.Mock).mockResolvedValue(null);
    let imgSeq = 0;
    (prisma.contentImage.create as jest.Mock).mockImplementation(async ({ data }) => ({
      id: `img-${imgSeq++}`,
      ...data,
    }));
    (prisma.contentImage.update as jest.Mock).mockImplementation(
      async ({ where, data }) => ({ id: where.id, ...data }),
    );
    (prisma.contentImage.findMany as jest.Mock).mockResolvedValue([
      { slideId: 's1', assetRole: ImageAssetRole.RENDERED, status: ImageAssetStatus.SUCCEEDED, isLatest: true },
      { slideId: 's2', assetRole: ImageAssetRole.RENDERED, status: ImageAssetStatus.SUCCEEDED, isLatest: true },
      { slideId: 's4', assetRole: ImageAssetRole.RENDERED, status: ImageAssetStatus.SUCCEEDED, isLatest: true },
    ]);
    (prisma.content.update as jest.Mock).mockResolvedValue({});
  });

  it('rejects generate when pipeline is GENERATING', async () => {
    (prisma.content.findUnique as jest.Mock).mockResolvedValueOnce({
      id: 'c1',
      status: ContentStatus.GENERATED,
      imagePipelineStatus: ImagePipelineStatus.GENERATING,
    });
    await expect(pipeline.generateAll('c1')).rejects.toThrow('already running');
  });

  it('sets PARTIAL when one slide original generation fails', async () => {
    await pipeline.generateAll('c1');
    expect(prisma.content.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          imagePipelineStatus: ImagePipelineStatus.PARTIAL,
        }),
      }),
    );
  });

  it('does not flip isLatest before API success on force regenerate', async () => {
    imageFactory.getProvider.mockReturnValueOnce({
      name: 'fail',
      generate: async () => {
        throw new Error('api fail');
      },
    });

    const singlePipeline = createPipeline(imageFactory, prisma, storage);
    await singlePipeline.generateSlide('c1', 's1', true);

    expect(prisma.contentImage.updateMany).not.toHaveBeenCalled();
    const failedCreate = (prisma.contentImage.create as jest.Mock).mock.calls.find(
      (c) => c[0].data.assetRole === ImageAssetRole.ORIGINAL,
    );
    expect(failedCreate?.[0].data.isLatest).toBe(false);
  });
});

describe('ImagePipelineService with FLUX provider', () => {
  const prisma = {
    content: { findUnique: jest.fn(), update: jest.fn() },
    contentSlide: { findMany: jest.fn(), findFirst: jest.fn(), findUnique: jest.fn() },
    contentImage: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    $transaction: jest.fn((fn) => fn(prisma)),
  } as unknown as PrismaService;

  const storage = {
    buildImageRelativePath: jest.fn(() => 'images/c1/s1/original_flux.png'),
    saveBuffer: jest.fn(async () => ({
      storagePath: 'images/c1/s1/original_flux.png',
      publicUrl: 'http://localhost/assets/images/c1/s1/original_flux.png',
    })),
    readBuffer: jest.fn(async () =>
      Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
        'base64',
      ),
    ),
  } as unknown as StorageService;

  const fluxGenerate = jest.fn(async () => ({
    provider: 'flux',
    model: 'flux-2-pro',
    imageBase64: Buffer.from('flux-img').toString('base64'),
    mimeType: 'image/jpeg',
  }));

  const imageFactory = {
    getProvider: jest.fn(() => ({
      name: 'flux',
      generate: fluxGenerate,
    })),
  };

  const config = {
    get: jest.fn((key: string, def?: unknown) => {
      const map: Record<string, unknown> = {
        'image.provider': 'flux',
        'image.fluxImageModel': 'flux-2-pro',
        'image.model': 'gemini-3.1-flash-image',
        'image.outputWidth': 1080,
        'image.outputHeight': 1080,
        'image.generationConcurrency': 2,
      };
      return map[key] ?? def;
    }),
  } as unknown as ConfigService;

  const brandGuides = {
    getActive: jest.fn().mockResolvedValue({
      brandName: 'B',
      primaryColor: '#111',
      accentColor: '#eee',
      secondaryColor: '#222',
      fontFamily: 'sans',
    }),
    getOne: jest.fn(),
    toVisualJson: jest.fn(() => ({ primaryColor: '#111' })),
  } as unknown as BrandGuideService;

  const usage = {
    recordImage: jest.fn(async () => ({ id: 'log1' })),
    sumImageCostsForContent: jest.fn(async () => 0.03),
  } as unknown as AiUsageService;

  const pipeline = new ImagePipelineService(
    prisma,
    config,
    storage,
    imageFactory as never,
    new ImagePromptBuilder(),
    new ImageRenderService(config),
    brandGuides,
    usage,
  );

  const visual = {
    visualStyle: 'editorial',
    composition: 'center',
    subject: 'abstract city',
    background: 'gradient',
    textPlacement: 'bottom',
    mood: 'calm',
    avoidEmbeddedText: true,
  };

  beforeEach(() => {
    jest.clearAllMocks();
    (prisma.content.findUnique as jest.Mock).mockResolvedValue({
      id: 'c1',
      status: ContentStatus.GENERATED,
      imagePipelineStatus: ImagePipelineStatus.NOT_STARTED,
      brandGuideId: null,
      attributionText: 'src',
      sourceName: 'News',
    });
    (prisma.contentSlide.findMany as jest.Mock).mockResolvedValue([
      { id: 's1', order: 1, visualDirection: visual },
    ]);
    (prisma.contentSlide.findFirst as jest.Mock).mockResolvedValue({
      id: 's1',
      headline: '오늘의 주요 뉴스',
      subheadline: '부제',
      body: '본문',
      keyPoint: '핵심',
      visualDirection: visual,
    });
    (prisma.contentSlide.findUnique as jest.Mock).mockResolvedValue({
      id: 's1',
      headline: '오늘의 주요 뉴스',
      subheadline: '부제',
      body: '본문',
      keyPoint: '핵심',
      visualDirection: visual,
    });
    (prisma.contentImage.findFirst as jest.Mock).mockResolvedValue(null);
    (prisma.contentImage.findUnique as jest.Mock).mockImplementation(
      async ({ where }: { where: { id: string } }) => ({
        id: where.id,
        storagePath: 'images/c1/s1/original_flux.png',
        status: ImageAssetStatus.SUCCEEDED,
        assetRole: ImageAssetRole.ORIGINAL,
        isLatest: true,
      }),
    );
    let imgSeq = 0;
    (prisma.contentImage.create as jest.Mock).mockImplementation(async ({ data }) => ({
      id: `img-${imgSeq++}`,
      ...data,
    }));
    (prisma.contentImage.update as jest.Mock).mockImplementation(
      async ({ where, data }) => ({
        id: where.id,
        storagePath: 'images/c1/s1/original_flux.png',
        ...data,
      }),
    );
    (prisma.contentImage.findMany as jest.Mock).mockResolvedValue([
      {
        slideId: 's1',
        assetRole: ImageAssetRole.RENDERED,
        status: ImageAssetStatus.SUCCEEDED,
        isLatest: true,
      },
    ]);
    (prisma.content.update as jest.Mock).mockResolvedValue({});
  });

  it('runs visualDirection → FLUX → ORIGINAL → RENDERED → READY', async () => {
    const result = await pipeline.generateAll('c1');

    expect(imageFactory.getProvider).toHaveBeenCalled();
    expect(fluxGenerate).toHaveBeenCalledTimes(1);
    const call = fluxGenerate.mock.calls[0][0];
    expect(call.model).toBe('flux-2-pro');
    expect(call.prompt).toContain('abstract city');
    // themeHint prefers keyPoint over headline for visual meaning
    expect(call.prompt).toContain('핵심');
    expect(call.prompt).toMatch(/No text/i);
    expect(call.prompt).toMatch(/Do not paint/i);

    expect(storage.saveBuffer).toHaveBeenCalled();
    expect(usage.recordImage).toHaveBeenCalledWith(
      expect.objectContaining({
        provider: 'flux',
        model: 'flux-2-pro',
        operation: 'CONTENT_IMAGE_GENERATION',
        imageCount: 1,
        refType: 'ContentSlide',
        refId: 's1',
      }),
    );
    expect(prisma.content.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          imagePipelineStatus: ImagePipelineStatus.READY,
        }),
      }),
    );
    expect(result).toBeDefined();
  });
});
