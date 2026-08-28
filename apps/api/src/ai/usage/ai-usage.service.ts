import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';

export type RecordImageUsageInput = {
  provider: string;
  model: string;
  operation: string;
  imageCount?: number;
  outputTokens?: number;
  providerReportedCost?: number;
  executionMs?: number;
  refType?: string;
  refId?: string;
  metadata?: Record<string, unknown>;
};

export type ImageCostEstimate = {
  estimatedCost: number;
  costSource: 'provider_usage' | 'configured_price';
};

@Injectable()
export class AiUsageService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  estimateLlmCost(inputTokens = 0, outputTokens = 0): number {
    const inputPrice =
      this.config.get<number>('llm.inputPricePer1M') ?? 0.15;
    const outputPrice =
      this.config.get<number>('llm.outputPricePer1M') ?? 0.6;
    const cost =
      (inputTokens / 1_000_000) * inputPrice +
      (outputTokens / 1_000_000) * outputPrice;
    return Math.round(cost * 1_000_000) / 1_000_000;
  }

  estimateImageCost(input: {
    provider: string;
    outputTokens?: number;
    providerReportedCost?: number;
  }): ImageCostEstimate {
    if (
      input.providerReportedCost !== undefined &&
      input.providerReportedCost !== null &&
      !Number.isNaN(input.providerReportedCost)
    ) {
      return {
        estimatedCost: input.providerReportedCost,
        costSource: 'provider_usage',
      };
    }

    const provider = input.provider.toLowerCase();
    let perImage = this.config.get<number>('image.pricePerImage') ?? 0.034;

    if (provider === 'gemini' || provider === 'google') {
      const outputTokens = input.outputTokens ?? 1120;
      const pricePer1M =
        this.config.get<number>('image.geminiImageOutputPricePer1M') ?? 3.0;
      perImage = (outputTokens / 1_000_000) * pricePer1M;
    } else if (provider === 'openai') {
      perImage =
        this.config.get<number>('image.openaiImagePricePerImage') ?? 0.034;
    } else if (provider === 'flux') {
      perImage = this.config.get<number>('image.fluxImagePricePerImage') ?? 0.04;
    }

    return {
      estimatedCost: Math.round(perImage * 1_000_000) / 1_000_000,
      costSource: 'configured_price',
    };
  }

  async record(input: {
    provider: string;
    model: string;
    operation: string;
    inputTokens?: number;
    outputTokens?: number;
    totalTokens?: number;
    executionMs?: number;
    refType?: string;
    refId?: string;
    metadata?: Record<string, unknown>;
  }) {
    const estimatedCost = this.estimateLlmCost(
      input.inputTokens ?? 0,
      input.outputTokens ?? 0,
    );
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
        totalTokens,
        estimatedCost,
        executionMs: input.executionMs,
        refType: input.refType,
        refId: input.refId,
        metadata:
          input.metadata === undefined
            ? undefined
            : (input.metadata as object),
      },
    });
  }

  async recordImage(input: RecordImageUsageInput) {
    const cost = this.estimateImageCost({
      provider: input.provider,
      outputTokens: input.outputTokens,
      providerReportedCost: input.providerReportedCost,
    });

    return this.prisma.aIUsageLog.create({
      data: {
        provider: input.provider,
        model: input.model,
        operation: input.operation,
        imageCount: input.imageCount ?? 1,
        outputTokens: input.outputTokens,
        estimatedCost: cost.estimatedCost,
        executionMs: input.executionMs,
        refType: input.refType,
        refId: input.refId,
        metadata: {
          ...(input.metadata ?? {}),
          costSource: cost.costSource,
          providerReportedCost: input.providerReportedCost,
        },
      },
    });
  }

  async sumImageCostsForContent(contentId: string): Promise<number> {
    const slides = await this.prisma.contentSlide.findMany({
      where: { contentId },
      select: { id: true },
    });
    if (slides.length === 0) return 0;
    const logs = await this.prisma.aIUsageLog.findMany({
      where: {
        refType: 'ContentSlide',
        refId: { in: slides.map((s) => s.id) },
        operation: 'CONTENT_IMAGE_GENERATION',
      },
      select: { estimatedCost: true },
    });
    return logs.reduce((sum, log) => sum + (log.estimatedCost ?? 0), 0);
  }
}
