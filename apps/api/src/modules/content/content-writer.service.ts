import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BrandGuide, NewsAnalysis } from '@prisma/client';
import { LlmProviderFactory } from '../../ai/llm/llm-provider.factory';
import { AiUsageService } from '../../ai/usage/ai-usage.service';
import { PromptTemplateService } from '../analysis/prompt-template.service';
import { BrandGuideService } from './brand-guide.service';
import { ContentOutputValidator } from './content-output.validator';
import {
  CONTENT_DRAFT_JSON_SCHEMA,
  ContentDraft,
  ContentPlan,
} from './content.types';

@Injectable()
export class ContentWriterService {
  constructor(
    private readonly config: ConfigService,
    private readonly llmFactory: LlmProviderFactory,
    private readonly prompts: PromptTemplateService,
    private readonly validator: ContentOutputValidator,
    private readonly brandGuideService: BrandGuideService,
    private readonly usage: AiUsageService,
  ) {}

  async write(input: {
    analysis: NewsAnalysis;
    brand: BrandGuide;
    plan: ContentPlan;
    newsTitle: string;
    sourceName: string;
    sourceUrl: string | null;
    contentId: string;
  }): Promise<{
    draft: ContentDraft;
    usageLogId: string;
    model: string;
    provider: string;
    promptKey: string;
    promptVersion: number;
  }> {
    const prompt = await this.prompts.getActive('CONTENT_WRITING');
    const provider = this.llmFactory.getProvider();
    const payload = JSON.parse(prompt.template) as {
      system: string;
      user: string;
    };
    const user = payload.user
      .replace(/\{\{(\w+)\}\}/g, (_, key: string) => {
        const map: Record<string, string> = {
          brandGuideJson: JSON.stringify(
            this.brandGuideService.toPromptJson(input.brand),
          ),
          planJson: JSON.stringify(input.plan),
          analysisJson: JSON.stringify({
            summary: input.analysis.summary,
            event: input.analysis.event,
            keyFacts: input.analysis.keyFacts,
            facts: input.analysis.facts,
            inferences: input.analysis.inferences,
            uncertainties: input.analysis.uncertainties,
            whyItMatters: input.analysis.whyItMatters,
            background: input.analysis.background,
            impact: input.analysis.impact,
            keywords: input.analysis.keywords,
          }),
          newsTitle: input.newsTitle,
          sourceName: input.sourceName,
          sourceUrl: input.sourceUrl || '',
          hashtagMin: String(this.config.get('content.hashtagMin') ?? 5),
          hashtagMax: String(this.config.get('content.hashtagMax') ?? 10),
        };
        return map[key] ?? '';
      });

    const started = Date.now();
    const result = await provider.complete({
      temperature: 0.4,
      messages: [
        { role: 'system', content: payload.system },
        { role: 'user', content: user },
      ],
      jsonSchema: {
        name: 'content_draft',
        strict: true,
        schema: CONTENT_DRAFT_JSON_SCHEMA as unknown as Record<string, unknown>,
      },
    });

    const draft = this.validator.parseDraft(result.content, input.plan);
    const usageLog = await this.usage.record({
      provider: result.provider,
      model: result.model,
      operation: 'CONTENT_WRITING',
      inputTokens: result.inputTokens,
      outputTokens: result.outputTokens,
      totalTokens: result.totalTokens,
      executionMs: Date.now() - started,
      refType: 'Content',
      refId: input.contentId,
      metadata: { promptKey: prompt.key, promptVersion: prompt.version },
    });

    return {
      draft,
      usageLogId: usageLog.id,
      model: result.model,
      provider: result.provider,
      promptKey: prompt.key,
      promptVersion: prompt.version,
    };
  }
}
