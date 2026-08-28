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
import { AdminBasicAuthGuard } from '../../auth/admin-basic-auth.guard';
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

  @UseGuards(AdminBasicAuthGuard)
  @Post()
  create(@Body() dto: CreateNewsSourceDto) {
    return this.newsSourcesService.create(dto);
  }

  @UseGuards(AdminBasicAuthGuard)
  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateNewsSourceDto) {
    return this.newsSourcesService.update(id, dto);
  }

  @UseGuards(AdminBasicAuthGuard)
  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.newsSourcesService.remove(id);
  }
}
