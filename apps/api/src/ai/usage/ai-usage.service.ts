import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

export type RecordUsageInput = {
  provider: string;
  model: string;
  operation: string;
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
  imageCount?: number;
  executionMs?: number;
  refType?: string;
  refId?: string;
  metadata?: Record<string, unknown>;
};

@Injectable()
export class AiUsageService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  estimateCost(inputTokens = 0, outputTokens = 0): number {
    const inputPrice =
      this.config.get<number>('llm.inputPricePer1M') ?? 0.15;
    const outputPrice =
      this.config.get<number>('llm.outputPricePer1M') ?? 0.6;
    const cost =
      (inputTokens / 1_000_000) * inputPrice +
      (outputTokens / 1_000_000) * outputPrice;
    return Math.round(cost * 1_000_000) / 1_000_000;
  }

  estimateImageCost(imageCount = 1): number {
    const pricePerImage =
      this.config.get<number>('image.pricePerImage') ?? 0.04;
    const cost = imageCount * pricePerImage;
    return Math.round(cost * 1_000_000) / 1_000_000;
  }

  async record(input: RecordUsageInput) {
    const estimatedCost =
      input.imageCount != null && input.imageCount > 0
        ? this.estimateImageCost(input.imageCount)
        : this.estimateCost(input.inputTokens ?? 0, input.outputTokens ?? 0);
    const totalTokens =
      input.totalTokens ??
      (input.inputTokens ?? 0) + (input.outputTokens ?? 0);

    return this.prisma.aIUsageLog.create({
      data: {
        provider: input.provider,
        model: input.model,
        operation: input.operation,
        inputTokens: input.inputTokens,
        outputTokens: input.outputTokens,
        imageCount: input.imageCount,
        totalTokens,
        estimatedCost,
        executionMs: input.executionMs,
        refType: input.refType,
        refId: input.refId,
        metadata:
          input.metadata === undefined
            ? undefined
            : (input.metadata as Prisma.InputJsonValue),

      },
    });
  }
}
