import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class SettingsService {
  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  async getRuntimeSettings() {
    let systemSettings: Record<string, unknown> = {};
    let database: 'up' | 'down' = 'up';

    try {
      const dbSettings = await this.prisma.systemSetting.findMany();
      systemSettings = Object.fromEntries(
        dbSettings.map((item) => [item.key, item.value]),
      );
    } catch {
      database = 'down';
    }

    return {
      llmProvider: this.config.get<string>('llm.provider'),
      llmModel: this.config.get<string>('llm.model'),
      imageProvider: this.config.get<string>('image.provider'),
      imageModel: this.config.get<string>('image.model'),
      flags: this.config.get('flags'),
      database,
      systemSettings,
    };
  }
}
