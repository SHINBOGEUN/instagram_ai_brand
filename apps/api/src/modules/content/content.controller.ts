import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ContentStatus, Prisma } from '@prisma/client';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
} from 'class-validator';
import { BrandGuideService } from './brand-guide.service';
import { ContentGenerationService } from './content-generation.service';

class GenerateContentDto {
  @IsOptional()
  @IsBoolean()
  force?: boolean;

  @IsOptional()
  @IsIn(['SINGLE_IMAGE', 'CAROUSEL'])
  contentType?: 'SINGLE_IMAGE' | 'CAROUSEL';
}

class UpdateContentDto {
  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  caption?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  hashtags?: string[];

  @IsOptional()
  @IsString()
  cta?: string;

  @IsOptional()
  @IsString()
  attributionText?: string;
}

class UpdateSlideDto {
  @IsOptional()
  @IsString()
  headline?: string;

  @IsOptional()
  @IsString()
  subheadline?: string | null;

  @IsOptional()
  @IsString()
  body?: string;

  @IsOptional()
  @IsString()
  keyPoint?: string | null;

  @IsOptional()
  @IsString()
  overlayText?: string | null;
}

@Controller()
export class ContentController {
  constructor(
    private readonly contents: ContentGenerationService,
    private readonly brands: BrandGuideService,
  ) {}

  @Post('news/:newsId/contents/generate')
  generate(
    @Param('newsId') newsId: string,
    @Body() body: GenerateContentDto,
  ) {
    return this.contents.generate(newsId, {
      force: body?.force === true,
      contentType: body?.contentType,
    });
  }

  @Get('contents')
  list(
    @Query('newsId') newsId?: string,
    @Query('status') status?: ContentStatus,
  ) {
    return this.contents.list({ newsId, status });
  }

  @Get('contents/:id')
  getOne(@Param('id') id: string) {
    return this.contents.getOne(id);
  }

  @Patch('contents/:id')
  update(@Param('id') id: string, @Body() body: UpdateContentDto) {
    return this.contents.updateContent(id, body);
  }

  @Patch('contents/:id/slides/:slideId')
  updateSlide(
    @Param('id') id: string,
    @Param('slideId') slideId: string,
    @Body() body: UpdateSlideDto,
  ) {
    return this.contents.updateSlide(id, slideId, body);
  }

  @Post('contents/:id/regenerate')
  async regenerate(@Param('id') id: string) {
    const current = await this.contents.getOne(id);
    if (!current.newsId) {
      throw new BadRequestException('Content has no newsId');
    }
    return this.contents.generate(current.newsId, {
      force: true,
      contentType:
        current.type === 'SINGLE_IMAGE' || current.type === 'CAROUSEL'
          ? current.type
          : 'CAROUSEL',
    });
  }

  @Post('contents/:id/regenerate-writing')
  regenerateWriting(@Param('id') id: string) {
    return this.contents.regenerateWriting(id);
  }

  @Get('brand-guide')
  getBrandGuide() {
    return this.brands.getActive();
  }

  @Put('brand-guide/:id')
  updateBrandGuide(
    @Param('id') id: string,
    @Body()
    body: {
      brandName?: string;
      brandDescription?: string;
      toneOfVoice?: string;
      targetAudience?: string;
      ctaStyle?: string;
      contentRules?: string;
      primaryColor?: string;
      secondaryColor?: string;
      accentColor?: string;
      fontFamily?: string;
      imageStyle?: Record<string, unknown>;
      headlineStyle?: Record<string, unknown>;
      bodyStyle?: Record<string, unknown>;
      preferredExpressions?: string[];
      prohibitedExpressions?: string[];
    },
  ) {
    return this.brands.update(id, body as Prisma.BrandGuideUpdateInput);
  }
}
