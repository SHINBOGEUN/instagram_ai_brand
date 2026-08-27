import { Test, TestingModule } from '@nestjs/testing';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateNewsDto } from './dto/news.dto';
import { NewsSourcesService } from './news-sources.service';
import { PrismaService } from '../../prisma/prisma.service';

describe('News DTO validation', () => {
  it('requires title and sourceId', async () => {
    const dto = plainToInstance(CreateNewsDto, {});
    const errors = await validate(dto);
    const fields = errors.map((e) => e.property);
    expect(fields).toEqual(expect.arrayContaining(['title', 'sourceId']));
  });

  it('rejects invalid sourceUrl', async () => {
    const dto = plainToInstance(CreateNewsDto, {
      title: 'Hello',
      sourceId: 'src_1',
      sourceUrl: 'not-a-url',
    });
    const errors = await validate(dto);
    expect(errors.some((e) => e.property === 'sourceUrl')).toBe(true);
  });

  it('accepts valid payload', async () => {
    const dto = plainToInstance(CreateNewsDto, {
      title: 'Hello',
      sourceId: 'src_1',
      sourceUrl: 'https://example.com/x',
      status: 'COLLECTED',
    });
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });
});

describe('NewsSourcesService', () => {
  it('creates and lists sources', async () => {
    const prisma = {
      newsSource: {
        create: jest.fn().mockResolvedValue({
          id: 'src_1',
          name: 'Manual Desk',
          type: 'MANUAL',
          isActive: true,
        }),
        findMany: jest.fn().mockResolvedValue([
          { id: 'src_1', name: 'Manual Desk', type: 'MANUAL', isActive: true },
        ]),
        findUnique: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NewsSourcesService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    const service = module.get(NewsSourcesService);
    const created = await service.create({ name: 'Manual Desk' });
    expect(created.name).toBe('Manual Desk');

    const list = await service.findAll();
    expect(list).toHaveLength(1);
    expect(prisma.newsSource.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ type: 'MANUAL' }),
      }),
    );
  });
});
