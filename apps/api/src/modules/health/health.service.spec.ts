import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { HealthService } from './health.service';
import { PrismaService } from '../../prisma/prisma.service';

describe('HealthService', () => {
  it('returns ok when database responds', async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        HealthService,
        {
          provide: PrismaService,
          useValue: {
            $queryRaw: jest.fn().mockResolvedValue([{ '?column?': 1 }]),
          },
        },
        {
          provide: ConfigService,
          useValue: {
            get: (key: string) => {
              const map: Record<string, string> = {
                'llm.provider': 'openai',
                'llm.model': 'gpt-4o-mini',
                'image.provider': 'gemini',
                'image.model': 'gemini-3.1-flash-image',
              };
              return map[key];
            },
          },
        },
      ],
    }).compile();

    const service = module.get(HealthService);
    const result = await service.check();

    expect(result.status).toBe('ok');
    expect(result.database).toBe('up');
    expect(result.providers.llm).toBe('openai');
    expect(result.providers.image).toBe('gemini');
  });

  it('returns degraded when database is down', async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        HealthService,
        {
          provide: PrismaService,
          useValue: {
            $queryRaw: jest.fn().mockRejectedValue(new Error('db down')),
          },
        },
        {
          provide: ConfigService,
          useValue: {
            get: () => 'unknown',
          },
        },
      ],
    }).compile();

    const service = module.get(HealthService);
    const result = await service.check();

    expect(result.status).toBe('degraded');
    expect(result.database).toBe('down');
  });
});
