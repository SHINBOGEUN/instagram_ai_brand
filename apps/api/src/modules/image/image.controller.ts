import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { IsBoolean, IsOptional } from 'class-validator';
import { AdminBasicAuthGuard } from '../../auth/admin-basic-auth.guard';
import { ImagePipelineService } from './image-pipeline.service';

class ImageActionDto {
  @IsOptional()
  @IsBoolean()
  force?: boolean;
}

@Controller()
export class ImageController {
  constructor(private readonly pipeline: ImagePipelineService) {}

  @UseGuards(AdminBasicAuthGuard)
  @Post('contents/:id/images/generate')
  generateAll(@Param('id') id: string, @Body() body: ImageActionDto) {
    return this.pipeline.generateAll(id, body?.force === true);
  }

  @UseGuards(AdminBasicAuthGuard)
  @Post('contents/:id/slides/:slideId/images/generate')
  generateSlide(
    @Param('id') id: string,
    @Param('slideId') slideId: string,
    @Body() body: ImageActionDto,
  ) {
    return this.pipeline.generateSlide(id, slideId, body?.force === true);
  }

  @UseGuards(AdminBasicAuthGuard)
  @Post('contents/:id/images/render')
  renderAll(@Param('id') id: string) {
    return this.pipeline.renderAll(id);
  }

  @UseGuards(AdminBasicAuthGuard)
  @Post('contents/:id/slides/:slideId/images/render')
  renderSlide(@Param('id') id: string, @Param('slideId') slideId: string) {
    return this.pipeline.renderSlide(id, slideId);
  }

  @Get('contents/:id/images')
  listImages(@Param('id') id: string) {
    return this.pipeline.listImages(id);
  }
}
