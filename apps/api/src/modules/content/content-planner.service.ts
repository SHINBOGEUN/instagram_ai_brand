import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BrandGuide, NewsAnalysis } from '@prisma/client';
import { LlmProviderFactory } from '../../ai/llm/llm-provider.factory';
import { AiUsageService } from '../../ai/usage/ai-usage.service';
import { PromptTemplateService } from '../analysis/prompt-template.service';
import { BrandGuideService } from './brand-guide.service';
import { ContentOutputValidator } from './content-output.validator';
import {
  CONTENT_PLAN_JSON_SCHEMA,
  ContentPlan,
} from './content.types';

@Injectable()
export class ContentPlannerService {
  constructor(
    private readonly config: ConfigService,
    private readonly llmFactory: LlmProviderFactory,
    private readonly prompts: PromptTemplateService,
    private readonly validator: ContentOutputValidator,
    private readonly brandGuideService: BrandGuideService,
    private readonly usage: AiUsageService,
  ) {}

  async plan(input: {
    analysis: NewsAnalysis;
    brand: BrandGuide;
    newsTitle: string;
    sourceName: string;
    sourceUrl: string | null;
    contentTypeHint?: 'SINGLE_IMAGE' | 'CAROUSEL';
    contentId: string;
  }): Promise<{
    plan: ContentPlan;
    usageLogId: string;
    model: string;
    provider: string;
    promptKey: string;
    promptVersion: number;
  }> {
    const prompt = await this.prompts.getActive('CONTENT_PLANNING');
    const provider = this.llmFactory.getProvider();
    const payload = JSON.parse(prompt.template) as {
      system: string;
      user: string;
    };
    const defaultSlides =
      this.config.get<number>('content.carouselDefaultSlides') ?? 5;
    const user = payload.user.replace(/\{\{(\w+)\}\}/g, (_, key: string) => {
      const map: Record<string, string> = {
        contentTypeHint: input.contentTypeHint ?? 'CAROUSEL',
        slideCountHint: String(defaultSlides),
        carouselMin: String(this.config.get('content.carouselMinSlides') ?? 3),
        carouselMax: String(this.config.get('content.carouselMaxSlides') ?? 8),
        brandGuideJson: JSON.stringify(
          this.brandGuideService.toPromptJson(input.brand),
        ),
        analysisJson: JSON.stringify({
          summary: input.analysis.summary,
          event: input.analysis.event,
          keyFacts: input.analysis.keyFacts,
          facts: input.analysis.facts,
          inferences: input.analysis.inferences,
          uncertainties: input.analysis.uncertainties,
          affectedEntities: input.analysis.affectedEntities,
          whyItMatters: input.analysis.whyItMatters,
          background: input.analysis.background,
          impact: input.analysis.impact,
          keywords: input.analysis.keywords,
          importanceScore: input.analysis.importanceScore,
        }),
        newsTitle: input.newsTitle,
        sourceName: input.sourceName,
        sourceUrl: input.sourceUrl || '',
      };
      return map[key] ?? '';
    });

    const started = Date.now();
    const result = await provider.complete({
      temperature: 0.3,
      messages: [
        { role: 'system', content: payload.system },
        { role: 'user', content: user },
      ],
      jsonSchema: {
        name: 'content_plan',
        strict: true,
        schema: CONTENT_PLAN_JSON_SCHEMA as unknown as Record<string, unknown>,
      },
    });
    const plan = this.validator.parsePlan(result.content);
    const usageLog = await this.usage.record({
      provider: result.provider,
      model: result.model,
      operation: 'CONTENT_PLANNING',
      inputTokens: result.inputTokens,
      outputTokens: result.outputTokens,
      totalTokens: result.totalTokens,
      executionMs: Date.now() - started,
      refType: 'Content',
      refId: input.contentId,
      metadata: { promptKey: prompt.key, promptVersion: prompt.version },
    });

    return {
      plan,
      usageLogId: usageLog.id,
      model: result.model,
      provider: result.provider,
      promptKey: prompt.key,
      promptVersion: prompt.version,
    };
  }
}
