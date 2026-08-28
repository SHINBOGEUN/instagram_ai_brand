import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import configuration from './config/configuration';
import { PrismaModule } from './prisma/prisma.module';
import { HealthModule } from './modules/health/health.module';
import { SettingsModule } from './modules/settings/settings.module';
import { NewsModule } from './modules/news/news.module';
import { AnalysisModule } from './modules/analysis/analysis.module';
import { ContentModule } from './modules/content/content.module';
import { ImageModule } from './modules/image/image.module';
import { AiModule } from './ai/ai.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../../.env'],
      load: [configuration],
    }),
    PrismaModule,
    HealthModule,
    SettingsModule,
    AnalysisModule,
    NewsModule,
    ContentModule,
    ImageModule,
    AiModule,
  ],
})
export class AppModule {}
