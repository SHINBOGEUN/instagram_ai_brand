import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { NewsStatus } from '@prisma/client';
import { IsBoolean, IsOptional } from 'class-validator';
import { AdminBasicAuthGuard } from '../../auth/admin-basic-auth.guard';
import { NewsAnalysisService } from '../analysis/news-analysis.service';
import { CreateNewsDto, UpdateNewsDto } from './dto/news.dto';
import { NewsService } from './news.service';

class AnalyzeNewsDto {
  @IsOptional()
  @IsBoolean()
  force?: boolean;
}

@Controller('news')
export class NewsController {
  constructor(
    private readonly newsService: NewsService,
    private readonly analysisService: NewsAnalysisService,
  ) {}

  @Get()
  findAll(
    @Query('status') status?: NewsStatus,
    @Query('sourceId') sourceId?: string,
    @Query('search') search?: string,
  ) {
    return this.newsService.findAll({ status, sourceId, search });
  }

  @UseGuards(AdminBasicAuthGuard)
  @Post(':id/analyze')
  analyze(@Param('id') id: string, @Body() body: AnalyzeNewsDto) {
    return this.analysisService.analyze(id, { force: body?.force === true });
  }

  @Get(':id/analysis/history')
  getAnalysisHistory(@Param('id') id: string) {
    return this.analysisService.getHistory(id);
  }

  @Get(':id/analysis')
  getAnalysis(@Param('id') id: string) {
    return this.analysisService.getLatest(id);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.newsService.findOne(id);
  }

  @UseGuards(AdminBasicAuthGuard)
  @Post()
  create(@Body() dto: CreateNewsDto) {
    return this.newsService.create(dto);
  }

  @UseGuards(AdminBasicAuthGuard)
  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateNewsDto) {
    return this.newsService.update(id, dto);
  }

  @UseGuards(AdminBasicAuthGuard)
  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.newsService.remove(id);
  }
}
