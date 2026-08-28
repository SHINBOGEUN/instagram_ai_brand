import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { StorageModule } from '../../storage/storage.module';
import { InstagramGraphClient } from './instagram/instagram-graph.client';
import { INSTAGRAM_PUBLISHER } from './instagram/instagram-publisher.interface';
import { InstagramGraphPublisher } from './instagram/instagram-graph.publisher';
import { MockInstagramPublisher } from './instagram/mock-instagram.publisher';
import { MetaConnectivityService } from './meta-connectivity.service';
import { PublicImageUrlPreflightService } from './public-image-url-preflight.service';
import { PublicationController } from './publication.controller';
import { PublicationService } from './publication.service';
import { PublishAssetValidator } from './publish-asset.validator';
import { PublishConfirmationService } from './publish-confirmation.service';

@Module({
  imports: [ConfigModule, StorageModule],
  controllers: [PublicationController],
  providers: [
    PublicationService,
    PublishAssetValidator,
    PublishConfirmationService,
    PublicImageUrlPreflightService,
    MetaConnectivityService,
    MockInstagramPublisher,
    InstagramGraphClient,
    InstagramGraphPublisher,
    {
      provide: INSTAGRAM_PUBLISHER,
      inject: [ConfigService, MockInstagramPublisher, InstagramGraphPublisher],
      useFactory: (
        config: ConfigService,
        mock: MockInstagramPublisher,
        graph: InstagramGraphPublisher,
      ) => {
        const mode = (
          config.get<string>('instagram.publisher') ?? 'mock'
        ).toLowerCase();
        return mode === 'graph' ? graph : mock;
      },
    },
  ],
  exports: [PublicationService, MetaConnectivityService],
})
export class PublicationModule {}
