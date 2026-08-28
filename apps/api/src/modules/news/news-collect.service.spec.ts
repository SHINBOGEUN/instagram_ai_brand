import { BadRequestException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../../prisma/prisma.service';
import { NewsApiCollector } from './collectors/news-api.collector';
import { RssFeedCollector } from './collectors/rss-feed.collector';
import { NewsCollectService } from './news-collect.service';
import { NEWS_SOURCE_TYPES } from './news-source.types';

describe('NewsCollectService', () => {
  const prisma = {
    newsSource: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    news: {
      findUnique: jest.fn(),
      create: jest.fn(),
    },
  };

  const rss = {
    type: NEWS_SOURCE_TYPES.RSS,
    collect: jest.fn(),
  };

  const newsApi = {
    type: NEWS_SOURCE_TYPES.NEWS_API,
    collect: jest.fn(),
  };

  let service: NewsCollectService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        NewsCollectService,
        { provide: PrismaService, useValue: prisma },
        { provide: RssFeedCollector, useValue: rss },
        { provide: NewsApiCollector, useValue: newsApi },
      ],
    }).compile();
    service = module.get(NewsCollectService);
  });

  it('inserts new RSS items and skips duplicates by canonicalUrl', async () => {
    prisma.newsSource.findMany.mockResolvedValue([
      {
        id: 'src1',
        name: 'BBC World',
        type: NEWS_SOURCE_TYPES.RSS,
        ingestRole: 'PUBLISHER',
        feedUrl: 'https://feeds.bbci.co.uk/news/world/rss.xml',
        baseUrl: null,
        configJson: null,
        isActive: true,
      },
    ]);
    rss.collect.mockResolvedValue({
      items: [
        {
          title: 'Story A',
          sourceUrl: 'https://www.bbc.com/news/a?utm_source=rss',
          canonicalUrl: 'https://www.bbc.com/news/a',
          description: 'A',
          content: 'A',
        },
        {
          title: 'Story B',
          sourceUrl: 'https://www.bbc.com/news/b',
          canonicalUrl: 'https://www.bbc.com/news/b',
          description: 'B',
          content: 'B',
        },
      ],
      skipped: [],
    });
    prisma.news.findUnique
      .mockResolvedValueOnce(null) // canonical A
      .mockResolvedValueOnce(null) // sourceUrl A
      .mockResolvedValueOnce({ id: 'existing' }); // canonical B hit
    prisma.news.create.mockResolvedValue({ id: 'n1' });
    prisma.newsSource.update.mockResolvedValue({});

    const result = await service.collectAllActive();

    expect(rss.collect).toHaveBeenCalledTimes(1);
    expect(prisma.news.create).toHaveBeenCalledTimes(1);
    expect(prisma.news.create.mock.calls[0][0].data.imageUrl).toBeNull();
    expect(result.totals).toEqual({
      fetched: 2,
      inserted: 1,
      skipped: 1,
      failedSources: 0,
    });
    expect(result.results[0].insertedIds).toEqual(['n1']);
  });

  it('rejects MANUAL source on collectOne', async () => {
    prisma.newsSource.findUnique.mockResolvedValue({
      id: 'manual1',
      name: 'Manual',
      type: NEWS_SOURCE_TYPES.MANUAL,
      isActive: true,
    });

    await expect(service.collectOne('manual1')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('records per-source error without throwing the whole run', async () => {
    prisma.newsSource.findMany.mockResolvedValue([
      {
        id: 'src1',
        name: 'Broken feed',
        type: NEWS_SOURCE_TYPES.RSS,
        ingestRole: 'PUBLISHER',
        feedUrl: 'https://example.com/feed.xml',
        isActive: true,
      },
    ]);
    rss.collect.mockRejectedValue(new Error('timeout'));
    prisma.newsSource.update.mockResolvedValue({});

    const result = await service.collectAllActive();

    expect(result.totals.failedSources).toBe(1);
    expect(result.results[0].error).toContain('timeout');
  });
});
