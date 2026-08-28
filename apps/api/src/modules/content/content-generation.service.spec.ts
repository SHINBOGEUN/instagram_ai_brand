import { ConflictException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { AnalysisStatus, ContentStatus } from '@prisma/client';
import { PromptTemplateService } from '../analysis/prompt-template.service';
import { PrismaService } from '../../prisma/prisma.service';
import { BrandGuideService } from './brand-guide.service';
import { ContentGenerationService } from './content-generation.service';
import { ContentPlannerService } from './content-planner.service';
import { ContentWriterService } from './content-writer.service';

describe('ContentGenerationService', () => {
  let service: ContentGenerationService;
  let prisma: any;
  let plannerPlan: jest.Mock;
  let writerWrite: jest.Mock;

  const brand = {
    id: 'brand_1',
    brandName: 'Default News Brand',
  };

  const analysis = {
    id: 'an_1',
    newsId: 'news_1',
    status: AnalysisStatus.SUCCEEDED,
    isLatest: true,
    summary: 'summary',
  };

  const news = {
    id: 'news_1',
    title: 'Sample',
    sourceUrl: 'https://example.com/a',
    newsSource: { name: 'Wire' },
  };

  beforeEach(async () => {
    plannerPlan = jest.fn();
    writerWrite = jest.fn();
    prisma = {
      news: { findUnique: jest.fn() },
      newsAnalysis: { findFirst: jest.fn(), findUnique: jest.fn() },
      content: {
        findFirst: jest.fn(),
        findMany: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      contentSlide: {
        deleteMany: jest.fn(),
        createMany: jest.fn(),
        update: jest.fn(),
      },
      contentImage: {
        updateMany: jest.fn(),
        findMany: jest.fn(),
      },
      aIUsageLog: {
        findMany: jest.fn().mockResolvedValue([
          { estimatedCost: 0.001 },
          { estimatedCost: 0.002 },
        ]),
      },
      $transaction: jest.fn(async (arg: any) => {
        if (typeof arg === 'function') return arg(prisma);
        if (Array.isArray(arg)) {
          return Promise.all(arg);
        }
        return arg;
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ContentGenerationService,
        { provide: PrismaService, useValue: prisma },
        {
          provide: ConfigService,
          useValue: {
            get: (key: string) => {
              if (key === 'llm.model') return 'gpt-4o-mini';
              if (key === 'llm.provider') return 'openai';
              return undefined;
            },
          },
        },
        {
          provide: BrandGuideService,
          useValue: {
            getActive: jest.fn().mockResolvedValue(brand),
            getOne: jest.fn().mockResolvedValue(brand),
          },
        },
        {
          provide: ContentPlannerService,
          useValue: { plan: plannerPlan },
        },
        {
          provide: ContentWriterService,
          useValue: { write: writerWrite },
        },
        {
          provide: PromptTemplateService,
          useValue: {
            getActive: jest.fn().mockImplementation(async (key: string) => ({
              key,
              version: 1,
            })),
          },
        },
      ],
    }).compile();

    service = module.get(ContentGenerationService);
  });

  it('generates content with planner+writer usage and versioning', async () => {
    prisma.news.findUnique.mockResolvedValue(news);
    prisma.newsAnalysis.findFirst.mockResolvedValue(analysis);
    prisma.content.findFirst
      .mockResolvedValueOnce(null) // running
      .mockResolvedValueOnce(null) // reusable
      .mockResolvedValueOnce(null); // latest version
    prisma.content.create.mockResolvedValue({
      id: 'c1',
      version: 1,
      status: ContentStatus.GENERATING,
    });
    plannerPlan.mockResolvedValue({
      plan: {
        contentType: 'CAROUSEL',
        hook: 'hook',
        angle: 'angle',
        slideCount: 3,
        slides: [
          { order: 1, role: 'HOOK', claimLevel: 'NONE' },
          { order: 2, role: 'FACTS', claimLevel: 'FACT' },
          { order: 3, role: 'CTA', claimLevel: 'NONE' },
        ],
      },
      usageLogId: 'u1',
      model: 'gpt-4o-mini',
      provider: 'openai',
      promptKey: 'CONTENT_PLANNING',
      promptVersion: 1,
    });
    writerWrite.mockResolvedValue({
      draft: {
        title: 'Title',
        cta: 'CTA',
        attributionText: '출처: Wire',
        caption: 'caption',
        hashtags: ['#a', '#b', '#c', '#d', '#e'],
        slides: [
          {
            order: 1,
            headline: 'H1',
            subheadline: null,
            body: 'B1',
            keyPoint: null,
            overlayText: null,
            claimLevel: 'NONE',
            evidenceNote: null,
            visualDirection: { avoidEmbeddedText: true },
          },
          {
            order: 2,
            headline: 'H2',
            subheadline: null,
            body: 'B2',
            keyPoint: null,
            overlayText: null,
            claimLevel: 'FACT',
            evidenceNote: 'e',
            visualDirection: { avoidEmbeddedText: true },
          },
          {
            order: 3,
            headline: 'H3',
            subheadline: null,
            body: 'B3',
            keyPoint: null,
            overlayText: null,
            claimLevel: 'NONE',
            evidenceNote: null,
            visualDirection: { avoidEmbeddedText: true },
          },
        ],
      },
      usageLogId: 'u2',
      model: 'gpt-4o-mini',
      provider: 'openai',
      promptKey: 'CONTENT_WRITING',
      promptVersion: 1,
    });
    prisma.content.updateMany.mockResolvedValue({ count: 0 });
    prisma.contentSlide.deleteMany.mockResolvedValue({ count: 0 });
    prisma.contentSlide.createMany.mockResolvedValue({ count: 3 });
    prisma.content.update.mockResolvedValue({
      id: 'c1',
      status: ContentStatus.GENERATED,
      isLatest: true,
      totalEstimatedCost: 0.003,
      slides: [],
    });

    const result = await service.generate('news_1');
    expect(result.reused).toBe(false);
    expect(plannerPlan).toHaveBeenCalledTimes(1);
    expect(writerWrite).toHaveBeenCalledTimes(1);
    expect(result.content.totalEstimatedCost).toBe(0.003);
  });

  it('reuses fingerprint match unless force', async () => {
    prisma.news.findUnique.mockResolvedValue(news);
    prisma.newsAnalysis.findFirst.mockResolvedValue(analysis);
    prisma.content.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        id: 'existing',
        status: ContentStatus.GENERATED,
        isLatest: true,
        slides: [],
      });

    const result = await service.generate('news_1', { force: false });
    expect(result.reused).toBe(true);
    expect(plannerPlan).not.toHaveBeenCalled();
  });

  it('blocks concurrent GENERATING', async () => {
    prisma.news.findUnique.mockResolvedValue(news);
    prisma.newsAnalysis.findFirst.mockResolvedValue(analysis);
    prisma.content.findFirst.mockResolvedValue({
      status: ContentStatus.GENERATING,
    });
    await expect(service.generate('news_1')).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('regenerateWriting keeps plan and calls writer only', async () => {
    prisma.content.findUnique.mockResolvedValue({
      id: 'c1',
      newsId: 'news_1',
      newsAnalysisId: 'an_1',
      brandGuideId: 'brand_1',
      planJson: {
        contentType: 'CAROUSEL',
        slideCount: 1,
        slides: [{ order: 1, role: 'MAIN', claimLevel: 'FACT' }],
      },
      usageLogIds: ['u1'],
      sourceName: 'Wire',
      sourceUrl: 'https://example.com',
      status: ContentStatus.GENERATED,
      news: { title: 'Sample', newsSource: { name: 'Wire' } },
      slides: [],
      newsAnalysis: analysis,
      brandGuide: brand,
    });
    prisma.newsAnalysis.findUnique.mockResolvedValue(analysis);
    prisma.content.update.mockResolvedValue({ id: 'c1' });
    writerWrite.mockResolvedValue({
      draft: {
        title: 'T',
        cta: 'C',
        attributionText: 'S',
        caption: 'cap',
        hashtags: ['#a', '#b', '#c', '#d', '#e'],
        slides: [
          {
            order: 1,
            headline: 'H',
            subheadline: null,
            body: 'B',
            keyPoint: null,
            overlayText: null,
            claimLevel: 'FACT',
            evidenceNote: null,
            visualDirection: { avoidEmbeddedText: true },
          },
        ],
      },
      usageLogId: 'u2',
      model: 'gpt-4o-mini',
      provider: 'openai',
      promptKey: 'CONTENT_WRITING',
      promptVersion: 1,
    });
    prisma.contentImage.updateMany.mockResolvedValue({ count: 1 });
    prisma.contentSlide.deleteMany.mockResolvedValue({});
    prisma.contentSlide.createMany.mockResolvedValue({});
    prisma.content.update.mockResolvedValue({
      id: 'c1',
      status: ContentStatus.GENERATED,
      slides: [],
    });

    await service.regenerateWriting('c1');
    expect(plannerPlan).not.toHaveBeenCalled();
    expect(writerWrite).toHaveBeenCalledTimes(1);
  });
});
