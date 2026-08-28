import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { NewsSource, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
  CreateNewsSourceDto,
  UpdateNewsSourceDto,
} from './dto/news-source.dto';
import { NEWS_SOURCE_TYPES } from './news-source.types';
import { assertSafePublicHttpUrl } from './url-safety';

@Injectable()
export class NewsSourcesService {
  constructor(private readonly prisma: PrismaService) {}

  findAll(activeOnly = false): Promise<NewsSource[]> {
    return this.prisma.newsSource.findMany({
      where: activeOnly ? { isActive: true } : undefined,
      orderBy: { name: 'asc' },
    });
  }

  async findOne(id: string): Promise<NewsSource> {
    const source = await this.prisma.newsSource.findUnique({ where: { id } });
    if (!source) {
      throw new NotFoundException(`NewsSource not found: ${id}`);
    }
    return source;
  }

  create(dto: CreateNewsSourceDto): Promise<NewsSource> {
    const type = dto.type ?? NEWS_SOURCE_TYPES.MANUAL;
    const ingestRole = dto.ingestRole ?? defaultIngestRole(type, dto.feedUrl);
    this.assertCollectableConfig(type, dto.feedUrl, dto.configJson);

    return this.prisma.newsSource.create({
      data: {
        name: dto.name,
        type,
        baseUrl: dto.baseUrl,
        feedUrl: dto.feedUrl,
        configJson: dto.configJson as Prisma.InputJsonValue | undefined,
        ingestRole,
        policyNote: dto.policyNote,
        termsUrl: dto.termsUrl,
        attributionRequired: dto.attributionRequired ?? true,
        pollIntervalMinutes: dto.pollIntervalMinutes ?? 60,
        isActive: dto.isActive ?? true,
      },
    });
  }

  async update(id: string, dto: UpdateNewsSourceDto): Promise<NewsSource> {
    const existing = await this.findOne(id);
    const type = dto.type ?? existing.type;
    const feedUrl =
      dto.feedUrl !== undefined ? dto.feedUrl : existing.feedUrl;
    const configJson =
      dto.configJson !== undefined ? dto.configJson : existing.configJson;
    this.assertCollectableConfig(type, feedUrl, configJson);

    const data: Prisma.NewsSourceUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name;
    if (dto.type !== undefined) data.type = dto.type;
    if (dto.baseUrl !== undefined) data.baseUrl = dto.baseUrl;
    if (dto.feedUrl !== undefined) data.feedUrl = dto.feedUrl;
    if (dto.configJson !== undefined) {
      data.configJson =
        dto.configJson === null
          ? Prisma.JsonNull
          : (dto.configJson as Prisma.InputJsonValue);
    }
    if (dto.ingestRole !== undefined) data.ingestRole = dto.ingestRole;
    if (dto.policyNote !== undefined) data.policyNote = dto.policyNote;
    if (dto.termsUrl !== undefined) data.termsUrl = dto.termsUrl;
    if (dto.attributionRequired !== undefined) {
      data.attributionRequired = dto.attributionRequired;
    }
    if (dto.pollIntervalMinutes !== undefined) {
      data.pollIntervalMinutes = dto.pollIntervalMinutes;
    }
    if (dto.isActive !== undefined) data.isActive = dto.isActive;
    return this.prisma.newsSource.update({ where: { id }, data });
  }

  async remove(id: string): Promise<NewsSource> {
    await this.findOne(id);
    return this.prisma.newsSource.delete({ where: { id } });
  }

  private assertCollectableConfig(
    type: string,
    feedUrl?: string | null,
    configJson?: unknown,
  ) {
    if (type === NEWS_SOURCE_TYPES.RSS) {
      if (!feedUrl?.trim()) {
        throw new BadRequestException('RSS sources require feedUrl');
      }
      try {
        assertSafePublicHttpUrl(feedUrl, 'feedUrl');
      } catch (error) {
        throw new BadRequestException(
          error instanceof Error ? error.message : 'Unsafe feedUrl',
        );
      }
    }
    if (type === NEWS_SOURCE_TYPES.NEWS_API) {
      const cfg =
        configJson && typeof configJson === 'object' && !Array.isArray(configJson)
          ? (configJson as Record<string, unknown>)
          : {};
      const endpoint = cfg.endpoint === 'everything' ? 'everything' : 'top-headlines';
      if (endpoint === 'everything' && typeof cfg.query !== 'string') {
        throw new BadRequestException(
          'NEWS_API everything endpoint requires configJson.query',
        );
      }
    }
  }
}

function defaultIngestRole(type: string, feedUrl?: string | null): string {
  if (type !== NEWS_SOURCE_TYPES.RSS || !feedUrl) {
    return 'PUBLISHER';
  }
  try {
    const host = new URL(feedUrl).hostname.toLowerCase();
    if (host.includes('news.google.') || host === 'news.google.com') {
      return 'DISCOVERY';
    }
  } catch {
    // ignore
  }
  return 'PUBLISHER';
}
