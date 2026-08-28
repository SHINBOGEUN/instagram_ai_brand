import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { ContentStatus, ImageAssetRole, ImagePipelineStatus } from '@prisma/client';
import { AiUsageService } from '../../ai/usage/ai-usage.service';
import { ImageProviderFactory } from '../../providers/image/image-provider.factory';
import { MockImageProvider } from '../../providers/image/mock-image.provider';
import { PrismaService } from '../../prisma/prisma.service';
import { BrandGuideService } from '../content/brand-guide.service';
import { ContentGenerationService } from '../content/content-generation.service';
import { ImagePipelineService } from './image-pipeline.service';
import { ImagePromptBuilder } from './image-prompt.builder';
import { ImageRenderService } from './image-render.service';
import { StorageService } from './storage.service';

describe('ImagePipelineService', () => {
  let service: ImagePipelineService;
  let prisma: any;
  let storage: { saveImage: jest.Mock; readImage: jest.Mock };

  const brand = {
    id: 'brand_1',
    brandName: 'Default News Brand',
    primaryColor: '#0F6E56',
    secondaryColor: '#10233F',
    accentColor: '#E7F5F0',
    fontFamily: 'sans-serif',
    imageStyle: {},
    toneOfVoice: 'clear',
  };

  const content = {
    id: 'c1',
    status: ContentStatus.GENERATED,
    brandGuideId: 'brand_1',
    slides: [
      {
        id: 's1',
        order: 1,
        role: 'MAIN',
        headline: 'Headline',
        subheadline: 'Sub',
        body: 'Body text',
        keyPoint: 'Key',
        overlayText: null,
        visualDirection: {},
      },
    ],
  };

  beforeEach(async () => {
    storage = {
      saveImage: jest.fn().mockResolvedValue({
        storagePath: 'c1/background/slide-1.png',
        publicUrl: 'http://localhost:3001/api/v1/assets/c1/background/slide-1.png',
      }),
      readImage: jest.fn().mockResolvedValue(Buffer.from('fake')),
    };

    prisma = {
      content: { update: jest.fn() },
      contentImage: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        updateMany: jest.fn(),
        create: jest.fn(),
      },
      $transaction: jest.fn(async (fn: any) => fn(prisma)),
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        ImagePipelineService,
        ImagePromptBuilder,
        {
          provide: PrismaService,
          useValue: prisma,
        },
        {
          provide: ConfigService,
          useValue: {
            get: (key: string, fallback?: unknown) => {
              if (key === 'image.width') return 1080;
              if (key === 'image.height') return 1080;
              return fallback;
            },
          },
        },
        {
          provide: ContentGenerationService,
          useValue: { getOne: jest.fn().mockResolvedValue(content) },
        },
        {
          provide: BrandGuideService,
          useValue: { getOne: jest.fn().mockResolvedValue(brand) },
        },
        {
          provide: ImageProviderFactory,
          useValue: {
            getProvider: () => new MockImageProvider(),
          },
        },
        {
          provide: ImageRenderService,
          useValue: {
            renderSlide: jest.fn().mockResolvedValue({
              storagePath: 'c1/rendered/slide-1.png',
              publicUrl: 'http://localhost:3001/api/v1/assets/c1/rendered/slide-1.png',
            }),
          },
        },
        { provide: StorageService, useValue: storage },
        {
          provide: AiUsageService,
          useValue: {
            record: jest.fn().mockResolvedValue({ id: 'usage_1', estimatedCost: 0.04 }),
          },
        },
      ],
    }).compile();

    service = moduleRef.get(ImagePipelineService);
  });

  it('generates background images for all slides', async () => {
    prisma.contentImage.findFirst.mockResolvedValue(null);
    prisma.contentImage.create.mockResolvedValue({
      id: 'img_1',
      role: ImageAssetRole.BACKGROUND,
      pipelineStatus: ImagePipelineStatus.GENERATED,
    });

    const result = await service.generateAll('c1');
    expect(result.images).toHaveLength(1);
    expect(prisma.content.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { imagePipelineStatus: ImagePipelineStatus.GENERATING },
      }),
    );
    expect(storage.saveImage).toHaveBeenCalled();
  });

  it('lists latest images for content', async () => {
    prisma.contentImage.findMany.mockResolvedValue([{ id: 'img_1' }]);
    const images = await service.listImages('c1');
    expect(images).toHaveLength(1);
  });

  it('fails render when background is missing', async () => {
    prisma.contentImage.findFirst.mockResolvedValue(null);
    await expect(service.renderAll('c1')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});
