import { Injectable, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  NEWS_ANALYSIS_SYSTEM_PROMPT,
  NEWS_ANALYSIS_USER_TEMPLATE,
  NEWS_IMPORTANCE_TEMPLATE,
} from './prompt.constants';

@Injectable()
export class PromptTemplateService implements OnModuleInit {
  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit() {
    try {
      await this.ensurePrompt(
        'NEWS_ANALYSIS',
        1,
        'News analysis + importance (single call)',
        JSON.stringify({
          system: NEWS_ANALYSIS_SYSTEM_PROMPT,
          user: NEWS_ANALYSIS_USER_TEMPLATE,
        }),
      );
      await this.ensurePrompt(
        'NEWS_IMPORTANCE',
        1,
        'Importance re-score only (future)',
        NEWS_IMPORTANCE_TEMPLATE,
        false,
      );
    } catch {
      // DB may be unavailable at boot in degraded mode
    }
  }

  async getActive(key: string) {
    const active = await this.prisma.promptTemplate.findFirst({
      where: { key, isActive: true },
      orderBy: { version: 'desc' },
    });
    if (active) {
      return active;
    }
    return this.prisma.promptTemplate.findFirstOrThrow({
      where: { key },
      orderBy: { version: 'desc' },
    });
  }

  private async ensurePrompt(
    key: string,
    version: number,
    name: string,
    template: string,
    isActive = true,
  ) {
    await this.prisma.promptTemplate.upsert({
      where: { key_version: { key, version } },
      create: { key, version, name, template, isActive },
      update: { name, template, isActive },
    });
  }
}
