import { ConfigService } from '@nestjs/config';
import { AiUsageService } from './ai-usage.service';
import { PrismaService } from '../../prisma/prisma.service';

describe('AiUsageService image costs', () => {
  const prisma = {
    aIUsageLog: { create: jest.fn(), findMany: jest.fn() },
    contentSlide: { findMany: jest.fn() },
  } as unknown as PrismaService;

  const config = {
    get: jest.fn((key: string, def?: unknown) => {
      const map: Record<string, unknown> = {
        'llm.inputPricePer1M': 0.15,
        'llm.outputPricePer1M': 0.6,
        'image.pricePerImage': 0.034,
        'image.geminiImageOutputPricePer1M': 3.0,
        'image.openaiImagePricePerImage': 0.034,
        'image.fluxImagePricePerImage': 0.04,
      };
      return map[key] ?? def;
    }),
  } as unknown as ConfigService;

  const service = new AiUsageService(prisma, config);

  it('uses provider reported cost when available', () => {
    const result = service.estimateImageCost({
      provider: 'gemini',
      providerReportedCost: 0.05,
    });
    expect(result.costSource).toBe('provider_usage');
    expect(result.estimatedCost).toBe(0.05);
  });

  it('estimates gemini from output tokens', () => {
    const result = service.estimateImageCost({
      provider: 'gemini',
      outputTokens: 1120,
    });
    expect(result.costSource).toBe('configured_price');
    expect(result.estimatedCost).toBeCloseTo(0.00336, 4);
  });

  it('estimates openai from configured per-image price', () => {
    const result = service.estimateImageCost({ provider: 'openai' });
    expect(result.estimatedCost).toBe(0.034);
  });

  it('estimates flux from configured per-image price', () => {
    const result = service.estimateImageCost({ provider: 'flux' });
    expect(result.estimatedCost).toBe(0.04);
  });
});
