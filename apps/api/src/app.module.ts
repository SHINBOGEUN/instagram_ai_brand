import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import configuration from './config/configuration';
import { AuthModule } from './auth/auth.module';
import { AuditModule } from './audit/audit.module';
import { PrismaModule } from './prisma/prisma.module';
import { HealthModule } from './modules/health/health.module';
import { SettingsModule } from './modules/settings/settings.module';
import { NewsModule } from './modules/news/news.module';
import { AnalysisModule } from './modules/analysis/analysis.module';
import { ContentModule } from './modules/content/content.module';
import { AiModule } from './ai/ai.module';
import { StorageModule } from './storage/storage.module';
import { ImageModule } from './modules/image/image.module';
import { PublicationModule } from './modules/publication/publication.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../../.env'],
      load: [configuration],
    }),
    PrismaModule,
    AuthModule,
    AuditModule,
    StorageModule,
    HealthModule,
    SettingsModule,
    AnalysisModule,
    NewsModule,
    ContentModule,
    ImageModule,
    PublicationModule,
    AiModule,
  ],
})
export class AppModule {}
