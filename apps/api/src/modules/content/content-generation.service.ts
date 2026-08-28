import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
  forwardRef,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AnalysisStatus,
  ContentStatus,
  ContentType,
  ImagePipelineStatus,
  ImageAssetRole,
  Prisma,
  SlideClaimLevel,
} from '@prisma/client';
import { createHash } from 'crypto';
import { PromptTemplateService } from '../analysis/prompt-template.service';
import { OpsAuditService } from '../../audit/ops-audit.service';
import { PrismaService } from '../../prisma/prisma.service';
import { PublicationService } from '../publication/publication.service';
import { BrandGuideService } from './brand-guide.service';
import { ContentPlannerService } from './content-planner.service';
import { ContentWriterService } from './content-writer.service';
import { ContentPlan } from './content.types';

@Injectable()
export class ContentGenerationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly brandGuides: BrandGuideService,
    private readonly planner: ContentPlannerService,
    private readonly writer: ContentWriterService,
    private readonly prompts: PromptTemplateService,
    @Optional()
    @Inject(forwardRef(() => PublicationService))
    private readonly publications?: PublicationService,
    @Optional() private readonly opsAudit?: OpsAuditService,
  ) {}

  async list(params?: { newsId?: string; status?: ContentStatus }) {
    return this.prisma.content.findMany({
      where: {
        newsId: params?.newsId,
        status: params?.status,
        isLatest: true,
      },
      include: {
        slides: { orderBy: { order: 'asc' } },
        news: { select: { id: true, title: true } },
        brandGuide: { select: { id: true, brandName: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getOne(id: string) {
    const content = await this.prisma.content.findUnique({
      where: { id },
      include: {
        slides: {
          orderBy: { order: 'asc' },
          include: {
            images: { where: { isLatest: true } },
          },
        },
        news: { include: { newsSource: true } },
        newsAnalysis: true,
        brandGuide: true,
      },
    });
    if (!content) throw new NotFoundException(`Content not found: ${id}`);
    return content;
  }

  async generate(
    newsId: string,
    options?: { force?: boolean; contentType?: 'SINGLE_IMAGE' | 'CAROUSEL' },
  ) {
    const force = options?.force === true;
    const news = await this.prisma.news.findUnique({
      where: { id: newsId },
      include: { newsSource: true },
    });
    if (!news) throw new NotFoundException(`News not found: ${newsId}`);

    const analysis = await this.prisma.newsAnalysis.findFirst({
      where: {
        newsId,
        status: AnalysisStatus.SUCCEEDED,
        isLatest: true,
      },
    });
    if (!analysis) {
      throw new BadRequestException(
        'Latest SUCCEEDED NewsAnalysis is required before content generation',
      );
    }

    const running = await this.prisma.content.findFirst({
      where: { newsId, status: ContentStatus.GENERATING },
    });
    if (running) {
      throw new ConflictException('Content generation already running');
    }

    const brand = await this.brandGuides.getActive();
    const planPrompt = await this.prompts.getActive('CONTENT_PLANNING');
    const writePrompt = await this.prompts.getActive('CONTENT_WRITING');
    const model = this.config.get<string>('llm.model') ?? 'gpt-4o-mini';
    const typeHint = options?.contentType ?? 'CAROUSEL';
    const fingerprint = this.fingerprint({
      newsAnalysisId: analysis.id,
      brandGuideId: brand.id,
      contentType: typeHint,
      planKey: planPrompt.key,
      planVersion: planPrompt.version,
      writeKey: writePrompt.key,
      writeVersion: writePrompt.version,
      model,
    });

    if (!force) {
      const reusable = await this.prisma.content.findFirst({
        where: {
          newsId,
          isLatest: true,
          generationFingerprint: fingerprint,
          status: { in: [ContentStatus.GENERATED, ContentStatus.EDITED] },
        },
        include: { slides: { orderBy: { order: 'asc' } } },
      });
      if (reusable) {
        return { content: reusable, reused: true };
      }
    }

    const latest = await this.prisma.content.findFirst({
      where: { newsId },
      orderBy: { version: 'desc' },
      select: { version: true },
    });
    const version = (latest?.version ?? 0) + 1;

    const placeholder = await this.prisma.content.create({
      data: {
        newsId,
        newsAnalysisId: analysis.id,
        brandGuideId: brand.id,
        type: typeHint as ContentType,
        status: ContentStatus.GENERATING,
        version,
        isLatest: false,
        generationFingerprint: fingerprint,
        sourceName: attributionName(news),
        sourceUrl: news.sourceUrl,
        attributionRequired: news.newsSource.attributionRequired ?? true,
        provider: this.config.get<string>('llm.provider') ?? 'openai',
        model,
      },
    });

    try {
      const planned = await this.planner.plan({
        analysis,
        brand,
        newsTitle: news.title,
        sourceName: attributionName(news),
        sourceUrl: news.sourceUrl,
        contentTypeHint: typeHint,
        contentId: placeholder.id,
      });

      const written = await this.writer.write({
        analysis,
        brand,
        plan: planned.plan,
        newsTitle: news.title,
        sourceName: attributionName(news),
        sourceUrl: news.sourceUrl,
        contentId: placeholder.id,
      });

      const totalCost = await this.sumCosts([
        planned.usageLogId,
        written.usageLogId,
      ]);

      const saved = await this.prisma.$transaction(async (tx) => {
        await tx.content.updateMany({
          where: {
            newsId,
            isLatest: true,
            status: {
              in: [ContentStatus.GENERATED, ContentStatus.EDITED],
            },
          },
          data: { isLatest: false },
        });

        await tx.contentSlide.deleteMany({ where: { contentId: placeholder.id } });
        await tx.contentSlide.createMany({
          data: written.draft.slides.map((slide) => ({
            contentId: placeholder.id,
            order: slide.order,
            role:
              planned.plan.slides.find((s) => s.order === slide.order)?.role ??
              'MAIN',
            headline: slide.headline,
            subheadline: slide.subheadline,
            body: slide.body,
            keyPoint: slide.keyPoint,
            overlayText: slide.overlayText,
            claimLevel: slide.claimLevel as SlideClaimLevel,
            showEvidence: Boolean(slide.evidenceNote),
            evidenceNote: slide.evidenceNote,
            visualDirection: slide.visualDirection as Prisma.InputJsonValue,
          })),
        });

        return tx.content.update({
          where: { id: placeholder.id },
          data: {
            isLatest: true,
            status: ContentStatus.GENERATED,
            type: planned.plan.contentType as ContentType,
            title: written.draft.title,
            hook: planned.plan.hook,
            angle: planned.plan.angle,
            cta: written.draft.cta,
            caption: written.draft.caption,
            hashtags: written.draft.hashtags,
            attributionText: written.draft.attributionText,
            planJson: planned.plan as unknown as Prisma.InputJsonValue,
            promptKeyPlan: planned.promptKey,
            promptVersionPlan: planned.promptVersion,
            promptKeyWrite: written.promptKey,
            promptVersionWrite: written.promptVersion,
            provider: written.provider,
            model: written.model,
            totalEstimatedCost: totalCost,
            usageLogIds: [planned.usageLogId, written.usageLogId],
            errorMessage: null,
          },
          include: { slides: { orderBy: { order: 'asc' } } },
        });
      });

      await this.opsAudit?.write({
        action: 'CONTENT_GENERATE',
        actor: 'admin',
        targetType: 'Content',
        targetId: saved.id,
        result: 'SUCCESS',
        metadata: { newsId, version: saved.version },
      });
      return { content: saved, reused: false };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Content generation failed';
      await this.prisma.content.update({
        where: { id: placeholder.id },
        data: {
          status: ContentStatus.FAILED,
          isLatest: false,
          errorMessage: message,
        },
      });
      throw error;
    }
  }

  async regenerateWriting(contentId: string) {
    const existing = await this.getOne(contentId);
    if (!existing.newsId || !existing.newsAnalysisId || !existing.planJson) {
      throw new BadRequestException('Content is missing plan/analysis linkage');
    }
    if (existing.status === ContentStatus.GENERATING) {
      throw new ConflictException('Content generation already running');
    }

    const analysis = await this.prisma.newsAnalysis.findUnique({
      where: { id: existing.newsAnalysisId },
    });
    if (!analysis || analysis.status !== AnalysisStatus.SUCCEEDED) {
      throw new BadRequestException('Succeeded analysis required');
    }
    const brand = await this.brandGuides.getOne(existing.brandGuideId ?? undefined);
    const news = existing.news;
    if (!news) throw new BadRequestException('News missing');

    const plan = existing.planJson as unknown as ContentPlan;
    await this.prisma.content.update({
      where: { id: contentId },
      data: { status: ContentStatus.GENERATING },
    });

    try {
      const written = await this.writer.write({
        analysis,
        brand,
        plan,
        newsTitle: news.title,
        sourceName: existing.sourceName || news.newsSource?.name || 'Source',
        sourceUrl: existing.sourceUrl,
        contentId,
      });
      const planUsageId =
        Array.isArray(existing.usageLogIds) && existing.usageLogIds[0]
          ? String(existing.usageLogIds[0])
          : null;
      const totalCost = await this.sumCosts(
        [planUsageId, written.usageLogId].filter(Boolean) as string[],
      );

      const saved = await this.prisma.$transaction(async (tx) => {
        await tx.contentImage.updateMany({
          where: {
            contentId,
            assetRole: ImageAssetRole.RENDERED,
            isLatest: true,
          },
          data: { isLatest: false },
        });
        await tx.contentSlide.deleteMany({ where: { contentId } });
        await tx.contentSlide.createMany({
          data: written.draft.slides.map((slide) => ({
            contentId,
            order: slide.order,
            role:
              plan.slides.find((s) => s.order === slide.order)?.role ?? 'MAIN',
            headline: slide.headline,
            subheadline: slide.subheadline,
            body: slide.body,
            keyPoint: slide.keyPoint,
            overlayText: slide.overlayText,
            claimLevel: slide.claimLevel as SlideClaimLevel,
            showEvidence: Boolean(slide.evidenceNote),
            evidenceNote: slide.evidenceNote,
            visualDirection: slide.visualDirection as Prisma.InputJsonValue,
          })),
        });
        return tx.content.update({
          where: { id: contentId },
          data: {
            status: ContentStatus.GENERATED,
            title: written.draft.title,
            cta: written.draft.cta,
            caption: written.draft.caption,
            hashtags: written.draft.hashtags,
            attributionText: written.draft.attributionText,
            promptKeyWrite: written.promptKey,
            promptVersionWrite: written.promptVersion,
            provider: written.provider,
            model: written.model,
            totalEstimatedCost: totalCost,
            usageLogIds: planUsageId
              ? [planUsageId, written.usageLogId]
              : [written.usageLogId],
            editedByHuman: false,
            errorMessage: null,
            imagePipelineStatus: ImagePipelineStatus.NOT_STARTED,
            imageEstimatedCost: null,
          },
          include: {
            slides: {
              orderBy: { order: 'asc' },
              include: { images: { where: { isLatest: true } } },
            },
          },
        });
      });
      await this.publications?.invalidateApprovalForContent(
        contentId,
        'content writing regenerated',
      );
      return saved;
    } catch (error) {
      await this.prisma.content.update({
        where: { id: contentId },
        data: {
          status: ContentStatus.FAILED,
          errorMessage:
            error instanceof Error ? error.message : 'Writing failed',
        },
      });
      throw error;
    }
  }

  async updateContent(
    id: string,
    data: {
      title?: string;
      caption?: string;
      hashtags?: string[];
      cta?: string;
      attributionText?: string;
    },
  ) {
    await this.getOne(id);
    const updated = await this.prisma.content.update({
      where: { id },
      data: {
        ...data,
        status: ContentStatus.EDITED,
        editedByHuman: true,
      },
      include: { slides: { orderBy: { order: 'asc' } } },
    });
    await this.publications?.invalidateApprovalForContent(
      id,
      'content fields edited',
    );
    return updated;
  }

  async updateSlide(
    contentId: string,
    slideId: string,
    data: {
      headline?: string;
      subheadline?: string | null;
      body?: string;
      keyPoint?: string | null;
      overlayText?: string | null;
    },
  ) {
    await this.getOne(contentId);
    await this.prisma.contentSlide.update({
      where: { id: slideId },
      data,
    });
    const updated = await this.prisma.content.update({
      where: { id: contentId },
      data: { status: ContentStatus.EDITED, editedByHuman: true },
      include: { slides: { orderBy: { order: 'asc' } } },
    });
    await this.publications?.invalidateApprovalForContent(
      contentId,
      'slide edited',
    );
    return updated;
  }

  private fingerprint(input: {
    newsAnalysisId: string;
    brandGuideId: string;
    contentType: string;
    planKey: string;
    planVersion: number;
    writeKey: string;
    writeVersion: number;
    model: string;
  }) {
    return createHash('sha256')
      .update(
        [
          input.newsAnalysisId,
          input.brandGuideId,
          input.contentType,
          `${input.planKey}:${input.planVersion}`,
          `${input.writeKey}:${input.writeVersion}`,
          input.model,
        ].join('|'),
      )
      .digest('hex');
  }

  private async sumCosts(ids: string[]) {
    if (ids.length === 0) return 0;
    const logs = await this.prisma.aIUsageLog.findMany({
      where: { id: { in: ids } },
      select: { estimatedCost: true },
    });
    return logs.reduce((sum, log) => sum + (log.estimatedCost ?? 0), 0);
  }
}

/** Prefer article host for DISCOVERY aggregators — do not present aggregator as the publisher. */
function attributionName(news: {
  sourceUrl: string | null;
  newsSource: { name: string; ingestRole?: string | null };
}): string {
  const role = (news.newsSource.ingestRole || 'PUBLISHER').toUpperCase();
  if (role === 'DISCOVERY' && news.sourceUrl) {
    try {
      const host = new URL(news.sourceUrl).hostname.replace(/^www\./, '');
      if (host) return host;
    } catch {
      // fall through
    }
  }
  return news.newsSource.name;
}
