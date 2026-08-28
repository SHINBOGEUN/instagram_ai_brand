import { Controller, Param, Post, UseGuards } from '@nestjs/common';
import { AdminBasicAuthGuard } from '../../auth/admin-basic-auth.guard';
import { NewsCollectService } from './news-collect.service';

@Controller()
@UseGuards(AdminBasicAuthGuard)
export class NewsCollectController {
  constructor(private readonly newsCollectService: NewsCollectService) {}

  /** Collect from all active RSS / NEWS_API sources. */
  @Post('news/collect')
  collectAll() {
    return this.newsCollectService.collectAllActive();
  }

  /** Collect from a single NewsSource. */
  @Post('news-sources/:id/collect')
  collectOne(@Param('id') id: string) {
    return this.newsCollectService.collectOne(id);
  }
}
