import { Module, forwardRef } from '@nestjs/common';
import { AiModule } from '../../ai/ai.module';
import { ContentModule } from '../content/content.module';
import { PublicationModule } from '../publication/publication.module';
import { ImageController } from './image.controller';
import { ImagePipelineService } from './image-pipeline.service';
import { ImagePromptBuilder } from './image-prompt.builder';
import { ImageRenderService } from './image-render.service';

@Module({
  imports: [AiModule, ContentModule, forwardRef(() => PublicationModule)],
  controllers: [ImageController],
  providers: [ImagePipelineService, ImagePromptBuilder, ImageRenderService],
  exports: [ImagePipelineService],
})
export class ImageModule {}
