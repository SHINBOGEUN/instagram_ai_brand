import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { News, NewsStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateNewsDto, UpdateNewsDto } from './dto/news.dto';

const newsInclude = {
  newsSource: true,
} satisfies Prisma.NewsInclude;

export type NewsWithSource = Prisma.NewsGetPayload<{
  include: typeof newsInclude;
}>;

@Injectable()
export class NewsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(params?: {
    status?: NewsStatus;
    sourceId?: string;
    search?: string;
  }): Promise<NewsWithSource[]> {
    const where: Prisma.NewsWhereInput = {};

    if (params?.status) {
      where.status = params.status;
    }
    if (params?.sourceId) {
      where.sourceId = params.sourceId;
    }
    if (params?.search) {
      where.OR = [
        { title: { contains: params.search, mode: 'insensitive' } },
        { description: { contains: params.search, mode: 'insensitive' } },
      ];
    }

    return this.prisma.news.findMany({
      where,
      include: newsInclude,
      orderBy: [{ collectedAt: 'desc' }, { createdAt: 'desc' }],
    });
  }

  async findOne(id: string): Promise<NewsWithSource> {
    const news = await this.prisma.news.findUnique({
      where: { id },
      include: newsInclude,
    });
    if (!news) {
      throw new NotFoundException(`News not found: ${id}`);
    }
    return news;
  }

  async create(dto: CreateNewsDto): Promise<NewsWithSource> {
    await this.ensureSourceExists(dto.sourceId);
    await this.ensureSourceUrlAvailable(dto.sourceUrl);

    try {
      return await this.prisma.news.create({
        data: {
          title: dto.title,
          description: dto.description,
          content: dto.content,
          sourceId: dto.sourceId,
          sourceUrl: dto.sourceUrl,
          author: dto.author,
          publishedAt: dto.publishedAt ? new Date(dto.publishedAt) : undefined,
          category: dto.category,
          language: dto.language ?? 'ko',
          imageUrl: dto.imageUrl,
          status: dto.status ?? NewsStatus.COLLECTED,
        },
        include: newsInclude,
      });
    } catch (error) {
      this.rethrowUniqueSourceUrl(error);
      throw error;
    }
  }

  async update(id: string, dto: UpdateNewsDto): Promise<NewsWithSource> {
    await this.findOne(id);

    if (dto.sourceId) {
      await this.ensureSourceExists(dto.sourceId);
    }
    if (dto.sourceUrl !== undefined && dto.sourceUrl !== null) {
      await this.ensureSourceUrlAvailable(dto.sourceUrl, id);
    }

    const data: Prisma.NewsUpdateInput = {};
    if (dto.title !== undefined) data.title = dto.title;
    if (dto.description !== undefined) data.description = dto.description;
    if (dto.content !== undefined) data.content = dto.content;
    if (dto.sourceId !== undefined) {
      data.newsSource = { connect: { id: dto.sourceId } };
    }
    if (dto.sourceUrl !== undefined) data.sourceUrl = dto.sourceUrl;
    if (dto.author !== undefined) data.author = dto.author;
    if (dto.publishedAt !== undefined) {
      data.publishedAt = dto.publishedAt ? new Date(dto.publishedAt) : null;
    }
    if (dto.category !== undefined) data.category = dto.category;
    if (dto.language !== undefined) data.language = dto.language;
    if (dto.imageUrl !== undefined) data.imageUrl = dto.imageUrl;
    if (dto.status !== undefined) data.status = dto.status;

    try {
      return await this.prisma.news.update({
        where: { id },
        data,
        include: newsInclude,
      });
    } catch (error) {
      this.rethrowUniqueSourceUrl(error);
      throw error;
    }
  }

  async remove(id: string): Promise<News> {
    await this.findOne(id);
    return this.prisma.news.delete({ where: { id } });
  }

  /**
   * Extension point for future title/content similarity dedupe (embeddings, etc.).
   * MVP only enforces unique sourceUrl.
   */
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  async findPotentialDuplicates(_input: {
    title: string;
    content?: string;
  }): Promise<NewsWithSource[]> {
    return [];
  }

  private async ensureSourceExists(sourceId: string) {
    const source = await this.prisma.newsSource.findUnique({
      where: { id: sourceId },
    });
    if (!source) {
      throw new NotFoundException(`NewsSource not found: ${sourceId}`);
    }
  }

  private async ensureSourceUrlAvailable(
    sourceUrl: string | undefined | null,
    excludeId?: string,
  ) {
    if (!sourceUrl) {
      return;
    }

    const existing = await this.prisma.news.findUnique({
      where: { sourceUrl },
    });
    if (existing && existing.id !== excludeId) {
      throw new ConflictException(
        `News with sourceUrl already exists: ${sourceUrl}`,
      );
    }
  }

  private rethrowUniqueSourceUrl(error: unknown): void {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw new ConflictException('News with the same sourceUrl already exists');
    }
  }
}
