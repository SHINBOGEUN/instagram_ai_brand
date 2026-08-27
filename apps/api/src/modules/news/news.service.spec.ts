import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { NewsStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { NewsService } from './news.service';

describe('NewsService', () => {
  let service: NewsService;
  let prisma: {
    newsSource: { findUnique: jest.Mock };
    news: {
      findMany: jest.Mock;
      findUnique: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
  };

  const source = {
    id: 'src_1',
    name: 'Test Wire',
    type: 'MANUAL',
    baseUrl: null,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const news = {
    id: 'news_1',
    title: 'Sample headline',
    description: 'desc',
    content: 'body',
    sourceUrl: 'https://example.com/a',
    author: 'Reporter',
    publishedAt: new Date('2026-08-01T00:00:00.000Z'),
    category: 'tech',
    language: 'ko',
    imageUrl: null,
    status: NewsStatus.COLLECTED,
    collectedAt: new Date(),
    createdAt: new Date(),
    updatedAt: new Date(),
    sourceId: 'src_1',
    topicId: null,
    newsSource: source,
  };

  beforeEach(async () => {
    prisma = {
      newsSource: {
        findUnique: jest.fn(),
      },
      news: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NewsService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get(NewsService);
  });

  it('creates news with NewsSource relation', async () => {
    prisma.newsSource.findUnique.mockResolvedValue(source);
    prisma.news.findUnique.mockResolvedValue(null);
    prisma.news.create.mockResolvedValue(news);

    const result = await service.create({
      title: 'Sample headline',
      sourceId: 'src_1',
      sourceUrl: 'https://example.com/a',
    });

    expect(result.id).toBe('news_1');
    expect(prisma.news.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          sourceId: 'src_1',
          title: 'Sample headline',
        }),
        include: { newsSource: true },
      }),
    );
  });

  it('lists news', async () => {
    prisma.news.findMany.mockResolvedValue([news]);
    const result = await service.findAll();
    expect(result).toHaveLength(1);
    expect(result[0].newsSource.name).toBe('Test Wire');
  });

  it('gets news by id', async () => {
    prisma.news.findUnique.mockResolvedValue(news);
    const result = await service.findOne('news_1');
    expect(result.title).toBe('Sample headline');
  });

  it('updates news', async () => {
    prisma.news.findUnique
      .mockResolvedValueOnce(news)
      .mockResolvedValueOnce(null);
    prisma.newsSource.findUnique.mockResolvedValue(source);
    prisma.news.update.mockResolvedValue({
      ...news,
      title: 'Updated',
      status: NewsStatus.ANALYZED,
    });

    const result = await service.update('news_1', {
      title: 'Updated',
      status: NewsStatus.ANALYZED,
    });

    expect(result.title).toBe('Updated');
    expect(result.status).toBe(NewsStatus.ANALYZED);
  });

  it('deletes news', async () => {
    prisma.news.findUnique.mockResolvedValue(news);
    prisma.news.delete.mockResolvedValue(news);
    const result = await service.remove('news_1');
    expect(result.id).toBe('news_1');
  });

  it('rejects duplicate sourceUrl', async () => {
    prisma.newsSource.findUnique.mockResolvedValue(source);
    prisma.news.findUnique.mockResolvedValue(news);

    await expect(
      service.create({
        title: 'Another',
        sourceId: 'src_1',
        sourceUrl: 'https://example.com/a',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('rejects missing NewsSource', async () => {
    prisma.newsSource.findUnique.mockResolvedValue(null);

    await expect(
      service.create({
        title: 'Another',
        sourceId: 'missing',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('maps prisma unique violation to ConflictException', async () => {
    prisma.newsSource.findUnique.mockResolvedValue(source);
    prisma.news.findUnique.mockResolvedValue(null);
    prisma.news.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('Unique', {
        code: 'P2002',
        clientVersion: '6.19.0',
      }),
    );

    await expect(
      service.create({
        title: 'Race',
        sourceId: 'src_1',
        sourceUrl: 'https://example.com/race',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});
