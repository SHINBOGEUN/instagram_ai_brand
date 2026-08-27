import {
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { NewsSource, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
  CreateNewsSourceDto,
  UpdateNewsSourceDto,
} from './dto/news-source.dto';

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
    return this.prisma.newsSource.create({
      data: {
        name: dto.name,
        type: dto.type ?? 'MANUAL',
        baseUrl: dto.baseUrl,
        isActive: dto.isActive ?? true,
      },
    });
  }

  async update(id: string, dto: UpdateNewsSourceDto): Promise<NewsSource> {
    await this.findOne(id);
    const data: Prisma.NewsSourceUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name;
    if (dto.type !== undefined) data.type = dto.type;
    if (dto.baseUrl !== undefined) data.baseUrl = dto.baseUrl;
    if (dto.isActive !== undefined) data.isActive = dto.isActive;
    return this.prisma.newsSource.update({ where: { id }, data });
  }

  async remove(id: string): Promise<NewsSource> {
    await this.findOne(id);
    return this.prisma.newsSource.delete({ where: { id } });
  }
}
