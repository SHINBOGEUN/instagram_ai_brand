import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  forwardRef,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ContentStatus,
  ImageAssetRole,
  ImageAssetStatus,
  ImagePipelineStatus,
  Prisma,
} from '@prisma/client';
import { createHash } from 'crypto';
import { AiUsageService } from '../../ai/usage/ai-usage.service';
import { OpsAuditService } from '../../audit/ops-audit.service';
import { ImageProviderFactory } from '../../providers/image/image-provider.factory';
import { PrismaService } from '../../prisma/prisma.service';
import { StorageService } from '../../storage/storage.service';
import { BrandGuideService } from '../content/brand-guide.service';
import { PublicationService } from '../publication/publication.service';
import { ImagePromptBuilder, VisualDirection } from './image-prompt.builder';
import { ImageRenderService } from './image-render.service';

@Injectable()
export class ImagePipelineService {
  private readonly logger = new Logger(ImagePipelineService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly storage: StorageService,
    private readonly imageFactory: ImageProviderFactory,
    private readonly promptBuilder: ImagePromptBuilder,
    private readonly renderService: ImageRenderService,
    private readonly brandGuides: BrandGuideService,
    private readonly usage: AiUsageService,
    @Optional()
    @Inject(forwardRef(() => PublicationService))
    private readonly publications?: PublicationService,
    @Optional() private readonly opsAudit?: OpsAuditService,
  ) {}

  async listImages(contentId: string) {
    await this.assertContent(contentId);
    return this.prisma.contentImage.findMany({
      where: { contentId, isLatest: true },
      orderBy: [{ slideId: 'asc' }, { assetRole: 'asc' }],
    });
  }

  async getContentWithImages(contentId: string) {
    const content = await this.prisma.content.findUnique({
      where: { id: contentId },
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
    if (!content) throw new NotFoundException(`Content not found: ${contentId}`);
    return content;
  }

  async generateAll(contentId: string, force = false) {
    const content = await this.assertContent(contentId);
    this.assertTextReady(content);
    if (content.imagePipelineStatus === ImagePipelineStatus.GENERATING) {
      throw new ConflictException('Image generation already running');
    }

    await this.prisma.content.update({
      where: { id: contentId },
      data: { imagePipelineStatus: ImagePipelineStatus.GENERATING },
    });

    const slides = await this.prisma.contentSlide.findMany({
      where: { contentId },
      orderBy: { order: 'asc' },
    });

    try {
      const concurrency =
        this.config.get<number>('image.generationConcurrency') ?? 2;
      await this.mapWithConcurrency(slides, concurrency, (slide) =>
        this.processSlide(contentId, slide.id, force),
      );
      await this.finalizePipelineStatus(contentId);
      await this.publications?.invalidateApprovalForContent(
        contentId,
        'images regenerated',
      );
      await this.opsAudit?.write({
        action: force ? 'IMAGE_REGENERATE' : 'IMAGE_GENERATE',
        actor: 'admin',
        targetType: 'Content',
        targetId: contentId,
        result: 'SUCCESS',
        metadata: { scope: 'all', force },
      });
      return this.getContentWithImages(contentId);
    } catch (error) {
      await this.finalizePipelineStatus(contentId);
      throw error;
    }
  }

  async generateSlide(
    contentId: string,
    slideId: string,
    force = false,
  ) {
    const content = await this.assertContent(contentId);
    this.assertTextReady(content);
    if (content.imagePipelineStatus === ImagePipelineStatus.GENERATING) {
      throw new ConflictException('Full image generation is running');
    }

    const slide = await this.prisma.contentSlide.findFirst({
      where: { id: slideId, contentId },
    });
    if (!slide) throw new NotFoundException(`Slide not found: ${slideId}`);

    const generating = await this.prisma.contentImage.findFirst({
      where: {
        slideId,
        status: ImageAssetStatus.GENERATING,
      },
    });
    if (generating) {
      throw new ConflictException('Slide image generation already running');
    }

    await this.processSlide(contentId, slideId, force);
    await this.finalizePipelineStatus(contentId);
    await this.publications?.invalidateApprovalForContent(
      contentId,
      'slide image regenerated',
    );
    await this.opsAudit?.write({
      action: force ? 'IMAGE_REGENERATE' : 'IMAGE_GENERATE',
      actor: 'admin',
      targetType: 'Content',
      targetId: contentId,
      result: 'SUCCESS',
      metadata: { scope: 'slide', slideId, force },
    });
    return this.getContentWithImages(contentId);
  }

  async renderAll(contentId: string) {
    const content = await this.assertContent(contentId);
    this.assertTextReady(content);
    const slides = await this.prisma.contentSlide.findMany({
      where: { contentId },
      orderBy: { order: 'asc' },
    });
    for (const slide of slides) {
      await this.renderSlideOnly(contentId, slide.id);
    }
    await this.finalizePipelineStatus(contentId);
    await this.publications?.invalidateApprovalForContent(
      contentId,
      'images re-rendered',
    );
    return this.getContentWithImages(contentId);
  }

  async renderSlide(contentId: string, slideId: string) {
    await this.assertContent(contentId);
    const slide = await this.prisma.contentSlide.findFirst({
      where: { id: slideId, contentId },
    });
    if (!slide) throw new NotFoundException(`Slide not found: ${slideId}`);
    await this.renderSlideOnly(contentId, slideId);
    await this.finalizePipelineStatus(contentId);
    await this.publications?.invalidateApprovalForContent(
      contentId,
      'slide re-rendered',
    );
    return this.getContentWithImages(contentId);
  }

  private async processSlide(
    contentId: string,
    slideId: string,
    force: boolean,
  ) {
    try {
      const original = await this.generateOriginal(contentId, slideId, force);
      if (original) {
        await this.renderSlideOnly(contentId, slideId, original.id);
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Slide image failed';
      this.logger.warn(`Slide ${slideId} image failed: ${message}`);
    }
  }

  private async generateOriginal(
    contentId: string,
    slideId: string,
    force: boolean,
  ) {
    const content = await this.prisma.content.findUnique({
      where: { id: contentId },
      include: { brandGuide: true },
    });
    const slide = await this.prisma.contentSlide.findUnique({
      where: { id: slideId },
    });
    if (!content || !slide) return null;

    const brand =
      content.brandGuide ??
      (await this.brandGuides.getActive());
    const brandVisual = this.brandGuides.toVisualJson(brand);
    const visual = (slide.visualDirection ?? {}) as VisualDirection;
    const sceneContext = {
      themeHint: slide.keyPoint || slide.headline,
      sceneHint: slide.body,
    };

    const providerName =
      this.config.get<string>('image.provider', 'gemini');
    const model = this.resolveImageModel(providerName);
    const fingerprint = this.imageFingerprint({
      contentId,
      slideId,
      visual,
      brandVisual,
      provider: providerName,
      model,
      sceneContext,
    });

    if (!force) {
      const existing = await this.prisma.contentImage.findFirst({
        where: {
          slideId,
          assetRole: ImageAssetRole.ORIGINAL,
          isLatest: true,
          status: ImageAssetStatus.SUCCEEDED,
          generationFingerprint: fingerprint,
        },
      });
      if (existing) {
        this.logger.debug(`Skip AI — fingerprint match slide ${slideId}`);
        return existing;
      }
    }

    const { prompt, negativePrompt } = this.promptBuilder.build(
      visual,
      brand,
      brandVisual,
      sceneContext,
    );

    const width = this.config.get<number>('image.outputWidth', 1080);
    const height = this.config.get<number>('image.outputHeight', 1080);

    const placeholder = await this.prisma.contentImage.create({
      data: {
        contentId,
        slideId,
        assetRole: ImageAssetRole.ORIGINAL,
        status: ImageAssetStatus.GENERATING,
        sourceType: 'AI',
        prompt,
        provider: providerName,
        model,
        generationFingerprint: fingerprint,
        isLatest: false,
      },
    });

    try {
      const provider = this.imageFactory.getProvider(providerName);
      const started = Date.now();
      // Provider-level retry only (max 1 retry). Do not wrap again here —
      // double retry would allow up to 4 billed API calls.
      const result = await provider.generate({
        prompt: `${prompt}\n\nAvoid: ${negativePrompt}`,
        model,
        width,
        height,
        aspectRatio: width === height ? '1:1' : undefined,
        avoidEmbeddedText: true,
        negativePrompt,
      });

      const buffer = await this.resolveImageBuffer(result);
      if (!buffer.length) {
        throw new Error('Empty image payload from provider');
      }

      const ts = Date.now();
      const saved = await this.storage.saveBuffer(
        this.storage.buildImageRelativePath(
          contentId,
          slideId,
          'original',
          ts,
        ),
        buffer,
      );

      const executionMs = Date.now() - started;
      await this.usage.recordImage({
        provider: result.provider,
        model: result.model,
        operation: 'CONTENT_IMAGE_GENERATION',
        imageCount: 1,
        outputTokens: result.outputTokens,
        executionMs,
        refType: 'ContentSlide',
        refId: slideId,
        metadata: { contentId, assetRole: 'ORIGINAL' },
      });

      return await this.prisma.$transaction(async (tx) => {
        await tx.contentImage.updateMany({
          where: {
            slideId,
            assetRole: ImageAssetRole.ORIGINAL,
            isLatest: true,
          },
          data: { isLatest: false },
        });
        const image = await tx.contentImage.update({
          where: { id: placeholder.id },
          data: {
            status: ImageAssetStatus.SUCCEEDED,
            storagePath: saved.storagePath,
            publicUrl: saved.publicUrl,
            width,
            height,
            isLatest: true,
            errorMessage: null,
          },
        });
        await tx.content.update({
          where: { id: contentId },
          data: {
            imageProvider: result.provider,
            imageModel: result.model,
          },
        });
        return image;
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Image generation failed';
      await this.prisma.contentImage.update({
        where: { id: placeholder.id },
        data: {
          status: ImageAssetStatus.FAILED,
          errorMessage: message,
        },
      });
      return null;
    }
  }

  private async renderSlideOnly(
    contentId: string,
    slideId: string,
    originalId?: string,
  ) {
    const content = await this.prisma.content.findUnique({
      where: { id: contentId },
    });
    const slide = await this.prisma.contentSlide.findUnique({
      where: { id: slideId },
    });
    if (!content || !slide) return;

    const original =
      originalId
        ? await this.prisma.contentImage.findUnique({ where: { id: originalId } })
        : await this.prisma.contentImage.findFirst({
            where: {
              slideId,
              assetRole: ImageAssetRole.ORIGINAL,
              isLatest: true,
              status: ImageAssetStatus.SUCCEEDED,
            },
          });

    if (!original?.storagePath) {
      throw new BadRequestException(
        `No succeeded ORIGINAL image for slide ${slideId}`,
      );
    }

    const brand = content.brandGuideId
      ? await this.brandGuides.getOne(content.brandGuideId)
      : await this.brandGuides.getActive();
    const brandVisual = this.brandGuides.toVisualJson(brand);
    const width = this.config.get<number>('image.outputWidth', 1080);
    const height = this.config.get<number>('image.outputHeight', 1080);

    const placeholder = await this.prisma.contentImage.create({
      data: {
        contentId,
        slideId,
        assetRole: ImageAssetRole.RENDERED,
        status: ImageAssetStatus.GENERATING,
        sourceType: 'AI',
        parentImageId: original.id,
        isLatest: false,
      },
    });

    try {
      const originalBuffer = await this.storage.readBuffer(original.storagePath);
      const renderedBuffer = await this.renderService.render({
        originalBuffer,
        slide,
        brand,
        brandVisual,
        content: {
          attributionText: content.attributionText,
          sourceName: content.sourceName,
        },
        width,
        height,
      });

      const ts = Date.now();
      const saved = await this.storage.saveBuffer(
        this.storage.buildImageRelativePath(
          contentId,
          slideId,
          'rendered',
          ts,
        ),
        renderedBuffer,
      );

      await this.prisma.$transaction(async (tx) => {
        await tx.contentImage.updateMany({
          where: {
            slideId,
            assetRole: ImageAssetRole.RENDERED,
            isLatest: true,
          },
          data: { isLatest: false },
        });
        await tx.contentImage.update({
          where: { id: placeholder.id },
          data: {
            status: ImageAssetStatus.SUCCEEDED,
            storagePath: saved.storagePath,
            publicUrl: saved.publicUrl,
            width,
            height,
            isLatest: true,
            errorMessage: null,
          },
        });
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Image render failed';
      await this.prisma.contentImage.update({
        where: { id: placeholder.id },
        data: {
          status: ImageAssetStatus.FAILED,
          errorMessage: message,
        },
      });
      throw error;
    }
  }

  private async finalizePipelineStatus(contentId: string) {
    const slides = await this.prisma.contentSlide.findMany({
      where: { contentId },
      select: { id: true },
    });
    const slideIds = slides.map((s) => s.id);
    const rendered = await this.prisma.contentImage.findMany({
      where: {
        slideId: { in: slideIds },
        assetRole: ImageAssetRole.RENDERED,
        isLatest: true,
      },
    });

    const succeeded = rendered.filter(
      (r) => r.status === ImageAssetStatus.SUCCEEDED,
    ).length;
    const failed = rendered.filter(
      (r) => r.status === ImageAssetStatus.FAILED,
    ).length;
    const generating = rendered.some(
      (r) => r.status === ImageAssetStatus.GENERATING,
    );

    let status: ImagePipelineStatus;
    if (generating) {
      status = ImagePipelineStatus.GENERATING;
    } else if (succeeded === slides.length && slides.length > 0) {
      status = ImagePipelineStatus.READY;
    } else if (succeeded > 0 && failed > 0) {
      status = ImagePipelineStatus.PARTIAL;
    } else if (succeeded > 0) {
      status = ImagePipelineStatus.PARTIAL;
    } else if (failed > 0) {
      status = ImagePipelineStatus.FAILED;
    } else {
      status = ImagePipelineStatus.NOT_STARTED;
    }

    const imageEstimatedCost = await this.usage.sumImageCostsForContent(
      contentId,
    );

    await this.prisma.content.update({
      where: { id: contentId },
      data: {
        imagePipelineStatus: status,
        imageEstimatedCost,
      },
    });
  }

  private async assertContent(contentId: string) {
    const content = await this.prisma.content.findUnique({
      where: { id: contentId },
    });
    if (!content) throw new NotFoundException(`Content not found: ${contentId}`);
    return content;
  }

  private assertTextReady(
    content: { status: ContentStatus },
  ) {
    const ok: ContentStatus[] = [
      ContentStatus.GENERATED,
      ContentStatus.EDITED,
      ContentStatus.REVIEW,
      ContentStatus.APPROVED,
    ];
    if (!ok.includes(content.status)) {
      throw new BadRequestException(
        'Content text must be GENERATED or EDITED before images',
      );
    }
  }

  private imageFingerprint(input: {
    contentId: string;
    slideId: string;
    visual: VisualDirection;
    brandVisual: Record<string, unknown>;
    provider: string;
    model: string;
    sceneContext?: { themeHint?: string | null; sceneHint?: string | null };
  }) {
    return createHash('sha256')
      .update(
        [
          input.contentId,
          input.slideId,
          JSON.stringify(input.visual),
          JSON.stringify(input.brandVisual),
          JSON.stringify(input.sceneContext ?? {}),
          input.provider,
          input.model,
        ].join('|'),
      )
      .digest('hex');
  }

  private resolveImageModel(providerName: string): string {
    const name = providerName.toLowerCase();
    if (name === 'flux') {
      return this.config.get<string>('image.fluxImageModel', 'flux-2-pro');
    }
    if (name === 'openai') {
      return this.config.get<string>(
        'image.openaiImageModel',
        'gpt-image-1.5',
      );
    }
    return this.config.get<string>('image.model', 'gemini-3.1-flash-image');
  }

  private async resolveImageBuffer(result: {
    imageBase64?: string;
    imageUrl?: string;
  }): Promise<Buffer> {
    if (result.imageBase64) {
      return Buffer.from(result.imageBase64, 'base64');
    }
    if (result.imageUrl) {
      const response = await fetch(result.imageUrl, {
        signal: AbortSignal.timeout(
          this.config.get<number>('image.requestTimeoutMs', 120000),
        ),
      });
      if (!response.ok) {
        throw new Error(
          `Failed to download provider image URL: HTTP ${response.status}`,
        );
      }
      return Buffer.from(await response.arrayBuffer());
    }
    return Buffer.alloc(0);
  }

  private async mapWithConcurrency<T>(
    items: T[],
    limit: number,
    fn: (item: T) => Promise<void>,
  ) {
    let index = 0;
    const workers = Array.from(
      { length: Math.min(limit, items.length) },
      async () => {
        while (index < items.length) {
          const i = index++;
          await fn(items[i]);
        }
      },
    );
    await Promise.all(workers);
  }
}
