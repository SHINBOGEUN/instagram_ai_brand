import { Injectable, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { ImportanceDimensions } from './analysis.types';
import { DEFAULT_IMPORTANCE_WEIGHTS } from './prompt.constants';

@Injectable()
export class ImportanceScoreService implements OnModuleInit {
  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit() {
    try {
      await this.prisma.systemSetting.upsert({
        where: { key: 'importance.weights' },
        create: {
          key: 'importance.weights',
          value: DEFAULT_IMPORTANCE_WEIGHTS,
        },
        update: {},
      });
    } catch {
      // DB may be unavailable at boot in degraded mode
    }
  }

  async getWeights(): Promise<Record<keyof ImportanceDimensions, number>> {
    const setting = await this.prisma.systemSetting.findUnique({
      where: { key: 'importance.weights' },
    });
    const value = (setting?.value ?? DEFAULT_IMPORTANCE_WEIGHTS) as Record<
      string,
      number
    >;
    return {
      publicInterest:
        value.publicInterest ?? DEFAULT_IMPORTANCE_WEIGHTS.publicInterest,
      impact: value.impact ?? DEFAULT_IMPORTANCE_WEIGHTS.impact,
      novelty: value.novelty ?? DEFAULT_IMPORTANCE_WEIGHTS.novelty,
      discussionPotential:
        value.discussionPotential ??
        DEFAULT_IMPORTANCE_WEIGHTS.discussionPotential,
      relevance: value.relevance ?? DEFAULT_IMPORTANCE_WEIGHTS.relevance,
      sourceReliability:
        value.sourceReliability ?? DEFAULT_IMPORTANCE_WEIGHTS.sourceReliability,
    };
  }

  async compute(ai: ImportanceDimensions) {
    const weights = await this.getWeights();
    const finalScore =
      Math.round(
        (ai.publicInterest * weights.publicInterest +
          ai.impact * weights.impact +
          ai.novelty * weights.novelty +
          ai.discussionPotential * weights.discussionPotential +
          ai.relevance * weights.relevance +
          ai.sourceReliability * weights.sourceReliability) *
          10,
      ) / 10;

    return {
      finalScore,
      scoreBreakdown: {
        ai,
        weights,
        finalScore,
        scale: '1-10',
        note: 'sourceReliability scores provided source/article reliability signals only; it is not ground-truth verification.',
      },
    };
  }
}
