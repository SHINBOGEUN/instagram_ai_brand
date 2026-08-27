import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  CreateNewsSourceDto,
  UpdateNewsSourceDto,
} from './dto/news-source.dto';
import { NewsSourcesService } from './news-sources.service';

@Controller('news-sources')
export class NewsSourcesController {
  constructor(private readonly newsSourcesService: NewsSourcesService) {}

  @Get()
  findAll(@Query('activeOnly') activeOnly?: string) {
    return this.newsSourcesService.findAll(activeOnly === 'true');
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.newsSourcesService.findOne(id);
  }

  @Post()
  create(@Body() dto: CreateNewsSourceDto) {
    return this.newsSourcesService.create(dto);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateNewsSourceDto) {
    return this.newsSourcesService.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.newsSourcesService.remove(id);
  }
}
