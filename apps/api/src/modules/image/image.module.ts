import { Module } from '@nestjs/common';
import { AiModule } from '../../ai/ai.module';
import { ContentModule } from '../content/content.module';
import { AssetsController } from './assets.controller';
import { ImagePipelineService } from './image-pipeline.service';
import { ImagePromptBuilder } from './image-prompt.builder';
import { ImageRenderService } from './image-render.service';
import { ImagesController, SlideImagesController } from './images.controller';
import { StorageService } from './storage.service';

@Module({
  imports: [AiModule, ContentModule],
  controllers: [ImagesController, SlideImagesController, AssetsController],
  providers: [
    StorageService,
    ImagePromptBuilder,
    ImageRenderService,
    ImagePipelineService,
  ],
  exports: [ImagePipelineService, StorageService],
})
export class ImageModule {}
