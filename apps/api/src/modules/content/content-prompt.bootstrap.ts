import { Injectable, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  CONTENT_PLANNING_SYSTEM,
  CONTENT_PLANNING_USER,
  CONTENT_WRITING_SYSTEM,
  CONTENT_WRITING_USER,
} from './content.types';

@Injectable()
export class ContentPromptBootstrap implements OnModuleInit {
  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit() {
    try {
      await this.upsert(
        'CONTENT_PLANNING',
        1,
        'Instagram content planning',
        JSON.stringify({
          system: CONTENT_PLANNING_SYSTEM,
          user: CONTENT_PLANNING_USER,
        }),
      );
      await this.upsert(
        'CONTENT_WRITING',
        1,
        'Instagram content writing',
        JSON.stringify({
          system: CONTENT_WRITING_SYSTEM,
          user: CONTENT_WRITING_USER,
        }),
      );
    } catch {
      // degraded boot
    }
  }

  private upsert(
    key: string,
    version: number,
    name: string,
    template: string,
  ) {
    return this.prisma.promptTemplate.upsert({
      where: { key_version: { key, version } },
      create: { key, version, name, template, isActive: true },
      update: { name, template, isActive: true },
    });
  }
}
