import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class HealthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async check() {
    let database: 'up' | 'down' = 'down';

    try {
      await this.prisma.$queryRaw`SELECT 1`;
      database = 'up';
    } catch {
      database = 'down';
    }

    return {
      status: database === 'up' ? 'ok' : 'degraded',
      service: 'instagram-ai-brand-api',
      timestamp: new Date().toISOString(),
      database,
      providers: {
        llm: this.config.get<string>('llm.provider'),
        llmModel: this.config.get<string>('llm.model'),
        image: this.config.get<string>('image.provider'),
        imageModel: this.config.get<string>('image.model'),
      },
    };
  }
}
