import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { AnalysisModule } from '../analysis/analysis.module';
import { NewsApiCollector } from './collectors/news-api.collector';
import { RssFeedCollector } from './collectors/rss-feed.collector';
import { NewsCollectController } from './news-collect.controller';
import { NewsCollectScheduler } from './news-collect.scheduler';
import { NewsCollectService } from './news-collect.service';
import { NewsController } from './news.controller';
import { NewsService } from './news.service';
import { NewsSourcesController } from './news-sources.controller';
import { NewsSourcesService } from './news-sources.service';

@Module({
  imports: [AnalysisModule, ScheduleModule.forRoot()],
  controllers: [
    NewsController,
    NewsSourcesController,
    NewsCollectController,
  ],
  providers: [
    NewsService,
    NewsSourcesService,
    NewsCollectService,
    NewsCollectScheduler,
    RssFeedCollector,
    NewsApiCollector,
  ],
  exports: [NewsService, NewsSourcesService, NewsCollectService],
})
export class NewsModule {}
