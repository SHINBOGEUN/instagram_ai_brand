import { Controller, Get, Param, Post } from '@nestjs/common';
import { ImagePipelineService } from './image-pipeline.service';

@Controller('contents/:contentId/images')
export class ImagesController {
  constructor(private readonly pipeline: ImagePipelineService) {}

  @Get()
  list(@Param('contentId') contentId: string) {
    return this.pipeline.listImages(contentId);
  }

  @Post('generate')
  generate(@Param('contentId') contentId: string) {
    return this.pipeline.generateAll(contentId);
  }

  @Post('render')
  render(@Param('contentId') contentId: string) {
    return this.pipeline.renderAll(contentId);
  }
}

@Controller('contents/:contentId/slides/:slideId/images')
export class SlideImagesController {
  constructor(private readonly pipeline: ImagePipelineService) {}

  @Post('regenerate')
  regenerate(
    @Param('contentId') contentId: string,
    @Param('slideId') slideId: string,
  ) {
    return this.pipeline.regenerateSlide(contentId, slideId);
  }
}
