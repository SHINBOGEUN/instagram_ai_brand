import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { NewsSource, Prisma } from '@prisma/client';
import { OpsAuditService } from '../../audit/ops-audit.service';
import { PrismaService } from '../../prisma/prisma.service';
import { NewsApiCollector } from './collectors/news-api.collector';
import {
  CollectedNewsItem,
  CollectSkipReason,
  NewsFeedCollector,
} from './collectors/news-feed.types';
import { RssFeedCollector } from './collectors/rss-feed.collector';
import {
  isCollectableSourceType,
  NEWS_SOURCE_TYPES,
} from './news-source.types';

export type SourceCollectResult = {
  sourceId: string;
  sourceName: string;
  sourceType: string;
  ingestRole: string;
  fetched: number;
  inserted: number;
  skipped: number;
  skipReasons: Partial<Record<CollectSkipReason, number>>;
  error?: string;
  insertedIds: string[];
};

export type CollectRunResult = {
  ranAt: string;
  sourceCount: number;
  results: SourceCollectResult[];
  totals: {
    fetched: number;
    inserted: number;
    skipped: number;
    failedSources: number;
  };
};

@Injectable()
export class NewsCollectService {
  private readonly logger = new Logger(NewsCollectService.name);
  private readonly collectors: Map<string, NewsFeedCollector>;

  constructor(
    private readonly prisma: PrismaService,
    rss: RssFeedCollector,
    newsApi: NewsApiCollector,
    @Optional() private readonly opsAudit?: OpsAuditService,
  ) {
    this.collectors = new Map<string, NewsFeedCollector>([
      [rss.type, rss],
      [newsApi.type, newsApi],
    ]);
  }

  async collectAllActive(): Promise<CollectRunResult> {
    const sources = await this.prisma.newsSource.findMany({
      where: {
        isActive: true,
        type: { in: [NEWS_SOURCE_TYPES.RSS, NEWS_SOURCE_TYPES.NEWS_API] },
      },
      orderBy: { name: 'asc' },
    });
    return this.runSources(sources);
  }

  async collectOne(sourceId: string): Promise<CollectRunResult> {
    const source = await this.prisma.newsSource.findUnique({
      where: { id: sourceId },
    });
    if (!source) {
      throw new NotFoundException(`NewsSource not found: ${sourceId}`);
    }
    if (!source.isActive) {
      throw new BadRequestException(`NewsSource is inactive: ${source.name}`);
    }
    if (!isCollectableSourceType(source.type)) {
      throw new BadRequestException(
        `NewsSource type "${source.type}" is not collectable (use RSS or NEWS_API)`,
      );
    }
    return this.runSources([source]);
  }

  private async runSources(sources: NewsSource[]): Promise<CollectRunResult> {
    const results: SourceCollectResult[] = [];
    for (const source of sources) {
      results.push(await this.collectSource(source));
    }

    const totals = results.reduce(
      (acc, row) => {
        acc.fetched += row.fetched;
        acc.inserted += row.inserted;
        acc.skipped += row.skipped;
        if (row.error) acc.failedSources += 1;
        return acc;
      },
      { fetched: 0, inserted: 0, skipped: 0, failedSources: 0 },
    );

    const payload = {
      ranAt: new Date().toISOString(),
      sourceCount: sources.length,
      results,
      totals,
    };
    await this.opsAudit?.write({
      action: 'NEWS_COLLECT',
      actor: 'admin',
      targetType: 'NewsSource',
      result: totals.failedSources > 0 ? 'FAILED' : 'SUCCESS',
      metadata: {
        sourceCount: sources.length,
        inserted: totals.inserted,
        skipped: totals.skipped,
        fetched: totals.fetched,
        failedSources: totals.failedSources,
      },
    });
    return payload;
  }

  private async collectSource(source: NewsSource): Promise<SourceCollectResult> {
    const collector = this.collectors.get(source.type);
    const ingestRole = source.ingestRole || 'PUBLISHER';
    if (!collector) {
      const error = `No collector registered for type ${source.type}`;
      await this.markSourceError(source.id, error, 0, 0);
      return {
        sourceId: source.id,
        sourceName: source.name,
        sourceType: source.type,
        ingestRole,
        fetched: 0,
        inserted: 0,
        skipped: 0,
        skipReasons: {},
        error,
        insertedIds: [],
      };
    }

    try {
      const feed = await collector.collect({
        name: source.name,
        feedUrl: source.feedUrl,
        baseUrl: source.baseUrl,
        configJson: source.configJson,
        ingestRole,
      });

      const skipReasons = tallySkipReasons(feed.skipped);
      let inserted = 0;
      let skipped = feed.skipped.length;
      const insertedIds: string[] = [];

      for (const item of feed.items) {
        const created = await this.insertIfNew(source.id, item);
        if (created) {
          inserted += 1;
          insertedIds.push(created.id);
        } else {
          skipped += 1;
          skipReasons.duplicate_url = (skipReasons.duplicate_url ?? 0) + 1;
          this.logger.debug(
            `Skip duplicate_url source=${source.name} url=${item.sourceUrl}`,
          );
        }
      }

      await this.prisma.newsSource.update({
        where: { id: source.id },
        data: {
          lastCollectedAt: new Date(),
          lastCollectError: null,
          lastCollectInserted: inserted,
          lastCollectSkipped: skipped,
        },
      });

      this.logger.log(
        `Collected ${source.name} role=${ingestRole}: fetched=${feed.items.length} inserted=${inserted} skipped=${skipped} reasons=${JSON.stringify(skipReasons)}`,
      );

      return {
        sourceId: source.id,
        sourceName: source.name,
        sourceType: source.type,
        ingestRole,
        fetched: feed.items.length,
        inserted,
        skipped,
        skipReasons,
        insertedIds,
      };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unknown collect error';
      this.logger.warn(`Collect failed for ${source.name}: ${message}`);
      await this.markSourceError(source.id, message, 0, 0);
      return {
        sourceId: source.id,
        sourceName: source.name,
        sourceType: source.type,
        ingestRole,
        fetched: 0,
        inserted: 0,
        skipped: 0,
        skipReasons: {},
        error: message,
        insertedIds: [],
      };
    }
  }

  private async insertIfNew(
    sourceId: string,
    item: CollectedNewsItem,
  ): Promise<{ id: string } | null> {
    const existingByCanonical = item.canonicalUrl
      ? await this.prisma.news.findUnique({
          where: { canonicalUrl: item.canonicalUrl },
          select: { id: true },
        })
      : null;
    if (existingByCanonical) {
      return null;
    }

    const existingByUrl = await this.prisma.news.findUnique({
      where: { sourceUrl: item.sourceUrl },
      select: { id: true },
    });
    if (existingByUrl) {
      return null;
    }

    try {
      // Store metadata + short summary only. Never archive full articles or article photos.
      const created = await this.prisma.news.create({
        data: {
          title: item.title.slice(0, 500),
          description: item.description?.slice(0, 800) ?? null,
          content: item.content?.slice(0, 800) ?? null,
          sourceUrl: item.sourceUrl,
          canonicalUrl: item.canonicalUrl,
          externalId: item.externalId?.slice(0, 500) ?? null,
          author: item.author?.slice(0, 200),
          publishedAt: item.publishedAt,
          category: item.category?.slice(0, 100),
          language: item.language ?? 'ko',
          imageUrl: null,
          sourceId,
          status: 'COLLECTED',
          collectedAt: new Date(),
        },
        select: { id: true },
      });
      return created;
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        return null;
      }
      throw error;
    }
  }

  private markSourceError(
    sourceId: string,
    error: string,
    inserted: number,
    skipped: number,
  ) {
    return this.prisma.newsSource.update({
      where: { id: sourceId },
      data: {
        lastCollectedAt: new Date(),
        lastCollectError: error.slice(0, 2000),
        lastCollectInserted: inserted,
        lastCollectSkipped: skipped,
      },
    });
  }
}

function tallySkipReasons(
  skipped: Array<{ reason: CollectSkipReason }>,
): Partial<Record<CollectSkipReason, number>> {
  const out: Partial<Record<CollectSkipReason, number>> = {};
  for (const row of skipped) {
    out[row.reason] = (out[row.reason] ?? 0) + 1;
  }
  return out;
}
