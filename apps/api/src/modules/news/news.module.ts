import { Module } from '@nestjs/common';
import { AnalysisModule } from '../analysis/analysis.module';
import { NewsController } from './news.controller';
import { NewsService } from './news.service';
import { NewsSourcesController } from './news-sources.controller';
import { NewsSourcesService } from './news-sources.service';

@Module({
  imports: [AnalysisModule],
  controllers: [NewsController, NewsSourcesController],
  providers: [NewsService, NewsSourcesService],
  exports: [NewsService, NewsSourcesService],
})
export class NewsModule {}
