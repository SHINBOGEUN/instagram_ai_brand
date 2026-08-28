import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ContentStatus,
  ImageAssetRole,
  ImagePipelineStatus,
  Prisma,
  ContentImage,
} from '@prisma/client';
import { AiUsageService } from '../../ai/usage/ai-usage.service';
import { ImageProviderFactory } from '../../providers/image/image-provider.factory';
import { PrismaService } from '../../prisma/prisma.service';
import { BrandGuideService } from '../content/brand-guide.service';
import { ContentGenerationService } from '../content/content-generation.service';
import { ImagePromptBuilder } from './image-prompt.builder';
import { ImageRenderService } from './image-render.service';
import { StorageService } from './storage.service';

@Injectable()
export class ImagePipelineService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly contents: ContentGenerationService,
    private readonly brands: BrandGuideService,
    private readonly imageProviders: ImageProviderFactory,
    private readonly promptBuilder: ImagePromptBuilder,
    private readonly renderService: ImageRenderService,
    private readonly storage: StorageService,
    private readonly usage: AiUsageService,
  ) {}

  async listImages(contentId: string) {
    await this.contents.getOne(contentId);
    return this.prisma.contentImage.findMany({
      where: { contentId, isLatest: true },
      orderBy: [{ slideId: 'asc' }, { role: 'asc' }],
    });
  }

  async generateAll(contentId: string) {
    const content = await this.contents.getOne(contentId);
    if (content.slides.length === 0) {
      throw new BadRequestException('Content has no slides to generate images for');
    }
    if (content.status === ContentStatus.GENERATING) {
      throw new BadRequestException('Content is still generating');
    }

    const brand = await this.brands.getOne(content.brandGuideId ?? undefined);
    await this.prisma.content.update({
      where: { id: contentId },
      data: { imagePipelineStatus: ImagePipelineStatus.GENERATING },
    });

    const results = [];
    try {
      for (const slide of content.slides) {
        const image = await this.generateSlideBackground(contentId, slide.id, brand);
        results.push(image);
      }
      await this.prisma.content.update({
        where: { id: contentId },
        data: { imagePipelineStatus: ImagePipelineStatus.GENERATED },
      });
      return { images: results };
    } catch (error) {
      await this.prisma.content.update({
        where: { id: contentId },
        data: { imagePipelineStatus: ImagePipelineStatus.FAILED },
      });
      throw error;
    }
  }

  async regenerateSlide(contentId: string, slideId: string) {
    const content = await this.contents.getOne(contentId);
    const slide = content.slides.find((s) => s.id === slideId);
    if (!slide) {
      throw new NotFoundException(`Slide not found: ${slideId}`);
    }
    const brand = await this.brands.getOne(content.brandGuideId ?? undefined);
    const image = await this.generateSlideBackground(contentId, slideId, brand);
    await this.prisma.content.update({
      where: { id: contentId },
      data: { imagePipelineStatus: ImagePipelineStatus.GENERATED },
    });
    return { image };
  }

  async renderAll(contentId: string) {
    const content = await this.contents.getOne(contentId);
    const brand = await this.brands.getOne(content.brandGuideId ?? undefined);

    await this.prisma.content.update({
      where: { id: contentId },
      data: { imagePipelineStatus: ImagePipelineStatus.RENDERING },
    });

    const rendered: ContentImage[] = [];
    try {
      for (const slide of content.slides) {
        const background = await this.prisma.contentImage.findFirst({
          where: {
            contentId,
            slideId: slide.id,
            role: ImageAssetRole.BACKGROUND,
            isLatest: true,
          },
        });
        if (!background?.storagePath) {
          throw new BadRequestException(
            `Missing background image for slide ${slide.order}`,
          );
        }

        const bgBuffer = await this.storage.readImage(background.storagePath);
        const result = await this.renderService.renderSlide({
          contentId,
          slide,
          brand,
          backgroundBuffer: bgBuffer,
        });

        await this.prisma.$transaction(async (tx) => {
          await tx.contentImage.updateMany({
            where: {
              contentId,
              slideId: slide.id,
              role: ImageAssetRole.RENDERED,
              isLatest: true,
            },
            data: { isLatest: false },
          });

          const latest = await tx.contentImage.findFirst({
            where: {
              contentId,
              slideId: slide.id,
              role: ImageAssetRole.RENDERED,
            },
            orderBy: { version: 'desc' },
            select: { version: true },
          });
          const version = (latest?.version ?? 0) + 1;

          const image = await tx.contentImage.create({
            data: {
              contentId,
              slideId: slide.id,
              role: ImageAssetRole.RENDERED,
              version,
              isLatest: true,
              pipelineStatus: ImagePipelineStatus.RENDERED,
              sourceType: 'AI',
              storagePath: result.storagePath,
              publicUrl: result.publicUrl,
              provider: 'canvas',
              model: 'napi-rs-canvas',
              metadata: {
                backgroundImageId: background.id,
              } as Prisma.InputJsonValue,
            },
          });
          rendered.push(image);
        });
      }

      await this.prisma.content.update({
        where: { id: contentId },
        data: { imagePipelineStatus: ImagePipelineStatus.RENDERED },
      });
      return { images: rendered };
    } catch (error) {
      await this.prisma.content.update({
        where: { id: contentId },
        data: { imagePipelineStatus: ImagePipelineStatus.FAILED },
      });
      throw error;
    }
  }

  private async generateSlideBackground(
    contentId: string,
    slideId: string,
    brand: Awaited<ReturnType<BrandGuideService['getOne']>>,
  ) {
    const content = await this.contents.getOne(contentId);
    const slide = content.slides.find((s) => s.id === slideId);
    if (!slide) throw new NotFoundException(`Slide not found: ${slideId}`);

    const prompt = this.promptBuilder.buildBackgroundPrompt(slide, brand);
    const provider = this.imageProviders.getProvider();
    const started = Date.now();
    const generated = await provider.generate({
      prompt,
      width: this.config.get<number>('image.width', 1080),
      height: this.config.get<number>('image.height', 1080),
      avoidEmbeddedText: true,
    });

    if (!generated.imageBase64) {
      throw new BadRequestException('Image provider returned no image data');
    }

    const buffer = Buffer.from(generated.imageBase64, 'base64');
    const relativePath = `${contentId}/background/slide-${slide.order}-v${Date.now()}.png`;
    const saved = await this.storage.saveImage(
      relativePath,
      buffer,
      generated.mimeType ?? 'image/png',
    );

    const usageLog = await this.usage.record({
      provider: generated.provider,
      model: generated.model,
      operation: 'IMAGE_GENERATION',
      imageCount: 1,
      executionMs: Date.now() - started,
      refType: 'content',
      refId: contentId,
      metadata: { slideId, role: ImageAssetRole.BACKGROUND },
    });

    return this.prisma.$transaction(async (tx) => {
      await tx.contentImage.updateMany({
        where: {
          contentId,
          slideId,
          role: ImageAssetRole.BACKGROUND,
          isLatest: true,
        },
        data: { isLatest: false },
      });

      const latest = await tx.contentImage.findFirst({
        where: { contentId, slideId, role: ImageAssetRole.BACKGROUND },
        orderBy: { version: 'desc' },
        select: { version: true },
      });
      const version = (latest?.version ?? 0) + 1;

      return tx.contentImage.create({
        data: {
          contentId,
          slideId,
          role: ImageAssetRole.BACKGROUND,
          version,
          isLatest: true,
          pipelineStatus: ImagePipelineStatus.GENERATED,
          sourceType: 'AI',
          storagePath: saved.storagePath,
          publicUrl: saved.publicUrl,
          prompt,
          provider: generated.provider,
          model: generated.model,
          metadata: {
            usageLogId: usageLog.id,
          } as Prisma.InputJsonValue,
        },
      });
    });
  }
}
