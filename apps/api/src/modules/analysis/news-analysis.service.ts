import {
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AnalysisStatus,
  NewsStatus,
  Prisma,
} from '@prisma/client';
import { LlmProviderFactory } from '../../ai/llm/llm-provider.factory';
import { AiUsageService } from '../../ai/usage/ai-usage.service';
import { OpsAuditService } from '../../audit/ops-audit.service';
import { PrismaService } from '../../prisma/prisma.service';
import { NEWS_ANALYSIS_JSON_SCHEMA } from './analysis.types';
import { AnalysisOutputValidator } from './analysis-output.validator';
import { ImportanceScoreService } from './importance-score.service';
import { NewsInputPreparer } from './news-input.preparer';
import { PromptTemplateService } from './prompt-template.service';

@Injectable()
export class NewsAnalysisService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly llmFactory: LlmProviderFactory,
    private readonly prompts: PromptTemplateService,
    private readonly preparer: NewsInputPreparer,
    private readonly validator: AnalysisOutputValidator,
    private readonly importance: ImportanceScoreService,
    private readonly usage: AiUsageService,
    @Optional() private readonly opsAudit?: OpsAuditService,
  ) {}

  async getLatest(newsId: string) {
    await this.ensureNews(newsId);
    const latestSuccess = await this.prisma.newsAnalysis.findFirst({
      where: { newsId, status: AnalysisStatus.SUCCEEDED, isLatest: true },
    });
    if (latestSuccess) {
      return latestSuccess;
    }
    return this.prisma.newsAnalysis.findFirst({
      where: { newsId },
      orderBy: { version: 'desc' },
    });
  }

  async getHistory(newsId: string) {
    await this.ensureNews(newsId);
    return this.prisma.newsAnalysis.findMany({
      where: { newsId },
      orderBy: { version: 'desc' },
    });
  }

  async analyze(newsId: string, options?: { force?: boolean }) {
    const force = options?.force === true;
    const news = await this.prisma.news.findUnique({
      where: { id: newsId },
      include: { newsSource: true },
    });
    if (!news) {
      throw new NotFoundException(`News not found: ${newsId}`);
    }

    const running = await this.prisma.newsAnalysis.findFirst({
      where: { newsId, status: AnalysisStatus.RUNNING },
    });
    if (running) {
      throw new ConflictException(
        'Analysis already running for this news. Try again later.',
      );
    }

    const prepared = this.preparer.prepare(news);
    const prompt = await this.prompts.getActive('NEWS_ANALYSIS');
    const provider = this.llmFactory.getProvider();
    const configuredModel =
      this.config.get<string>('llm.model') ?? undefined;

    if (!force) {
      const reusable = await this.prisma.newsAnalysis.findFirst({
        where: {
          newsId,
          status: AnalysisStatus.SUCCEEDED,
          isLatest: true,
          contentFingerprint: prepared.fingerprint,
          promptKey: prompt.key,
          promptVersion: prompt.version,
          provider: provider.name,
          ...(configuredModel ? { model: configuredModel } : {}),
        },
      });
      if (reusable) {
        return { analysis: reusable, reused: true };
      }
    }

    const latestVersion = await this.prisma.newsAnalysis.findFirst({
      where: { newsId },
      orderBy: { version: 'desc' },
      select: { version: true },
    });
    const version = (latestVersion?.version ?? 0) + 1;

    const runningRow = await this.prisma.newsAnalysis.create({
      data: {
        newsId,
        version,
        isLatest: false,
        status: AnalysisStatus.RUNNING,
        provider: provider.name,
        promptKey: prompt.key,
        promptVersion: prompt.version,
        contentFingerprint: prepared.fingerprint,
      },
    });

    const started = Date.now();
    try {
      const promptPayload = JSON.parse(prompt.template) as {
        system: string;
        user: string;
      };
      const userPrompt = this.preparer.renderTemplate(promptPayload.user, {
        title: prepared.title,
        description: prepared.description || '(none)',
        sourceName: prepared.sourceName,
        sourceUrl: prepared.sourceUrl || '(none)',
        publishedAt: prepared.publishedAt || '(unknown)',
        content: prepared.content || '(empty)',
        truncated: prepared.truncated ? 'true' : 'false',
      });

      const llmResult = await provider.complete({
        temperature: 0.2,
        messages: [
          { role: 'system', content: promptPayload.system },
          { role: 'user', content: userPrompt },
        ],
        jsonSchema: {
          name: 'news_analysis_result',
          strict: true,
          schema: NEWS_ANALYSIS_JSON_SCHEMA as unknown as Record<
            string,
            unknown
          >,
        },
      });

      const structured = this.validator.parseAndValidate(llmResult.content);
      const scored = await this.importance.compute(structured.importance);
      const executionMs = Date.now() - started;

      const usageLog = await this.usage.record({
        provider: llmResult.provider,
        model: llmResult.model,
        operation: 'NEWS_ANALYSIS',
        inputTokens: llmResult.inputTokens,
        outputTokens: llmResult.outputTokens,
        totalTokens: llmResult.totalTokens,
        executionMs,
        refType: 'NewsAnalysis',
        refId: runningRow.id,
        metadata: {
          newsId,
          promptKey: prompt.key,
          promptVersion: prompt.version,
          force,
          reused: false,
        },
      });

      const saved = await this.prisma.$transaction(async (tx) => {
        // Keep previous SUCCEEDED isLatest=true until this one succeeds.
        await tx.newsAnalysis.updateMany({
          where: { newsId, isLatest: true, status: AnalysisStatus.SUCCEEDED },
          data: { isLatest: false },
        });

        const updated = await tx.newsAnalysis.update({
          where: { id: runningRow.id },
          data: {
            isLatest: true,
            status: AnalysisStatus.SUCCEEDED,
            summary: structured.summary,
            event: structured.event,
            whyItMatters: structured.whyItMatters,
            background: structured.background,
            keyFacts: structured.keyFacts,
            facts: structured.facts,
            inferences: structured.inferences,
            uncertainties: structured.uncertainties,
            affectedEntities: structured.affectedEntities,
            impact: structured.impact,
            keywords: structured.keywords,
            importanceScore: scored.finalScore,
            scoreBreakdown: scored.scoreBreakdown as Prisma.InputJsonValue,
            sourceReliability: structured.importance.sourceReliability,
            provider: llmResult.provider,
            model: llmResult.model,
            analyzedAt: new Date(),
            usageLogId: usageLog.id,
            rawResponse: {
              structured,
              usage: llmResult.raw,
            } as Prisma.InputJsonValue,
            errorMessage: null,
          },
        });

        await tx.news.update({
          where: { id: newsId },
          data: { status: NewsStatus.ANALYZED },
        });

        return updated;
      });

      await this.opsAudit?.write({
        action: 'ANALYZE',
        actor: 'admin',
        targetType: 'News',
        targetId: newsId,
        result: 'SUCCESS',
        metadata: { analysisId: saved.id, reused: false },
      });
      return { analysis: saved, reused: false };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unknown analysis failure';
      await this.opsAudit?.write({
        action: 'ANALYZE',
        actor: 'admin',
        targetType: 'News',
        targetId: newsId,
        result: 'FAILED',
        errorCode: 'ANALYZE_FAILED',
        metadata: { message: message.slice(0, 200) },
      });
      await this.prisma.newsAnalysis.update({
        where: { id: runningRow.id },
        data: {
          status: AnalysisStatus.FAILED,
          isLatest: false,
          errorMessage: message,
          analyzedAt: new Date(),
        },
      });
      throw error;
    }
  }

  private async ensureNews(newsId: string) {
    const news = await this.prisma.news.findUnique({ where: { id: newsId } });
    if (!news) {
      throw new NotFoundException(`News not found: ${newsId}`);
    }
  }
}
