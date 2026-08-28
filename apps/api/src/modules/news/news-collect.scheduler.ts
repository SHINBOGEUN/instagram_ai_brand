import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { NewsCollectService } from './news-collect.service';

@Injectable()
export class NewsCollectScheduler {
  private readonly logger = new Logger(NewsCollectScheduler.name);
  private running = false;

  constructor(
    private readonly config: ConfigService,
    private readonly collectService: NewsCollectService,
  ) {}

  @Cron(CronExpression.EVERY_HOUR)
  async handleHourlyCollect() {
    if (!this.config.get<boolean>('news.autoCollectEnabled')) {
      return;
    }
    if (this.running) {
      this.logger.warn('Skipping scheduled collect: previous run still active');
      return;
    }

    this.running = true;
    try {
      const result = await this.collectService.collectAllActive();
      this.logger.log(
        `Scheduled collect done: sources=${result.sourceCount} inserted=${result.totals.inserted} skipped=${result.totals.skipped} failed=${result.totals.failedSources}`,
      );
    } catch (error) {
      this.logger.error(
        `Scheduled collect failed: ${error instanceof Error ? error.message : error}`,
      );
    } finally {
      this.running = false;
    }
  }
}
