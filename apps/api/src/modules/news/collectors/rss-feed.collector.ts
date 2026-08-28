import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Parser from 'rss-parser';
import { NEWS_SOURCE_TYPES } from '../news-source.types';
import { fetchSafePublicUrl } from '../safe-fetch';
import { canonicalizeNewsUrl } from '../url-canonicalize';
import { assertSafePublicHttpUrl } from '../url-safety';
import {
  CollectedNewsItem,
  CollectFeedResult,
  CollectSkipReason,
  NewsFeedCollector,
} from './news-feed.types';

type RssItem = {
  title?: string;
  link?: string;
  guid?: string;
  content?: string;
  contentSnippet?: string;
  summary?: string;
  creator?: string;
  author?: string;
  pubDate?: string;
  isoDate?: string;
  categories?: string[];
};

/** Max chars kept from RSS description/summary — never full article archive. */
const SUMMARY_MAX = 800;

@Injectable()
export class RssFeedCollector implements NewsFeedCollector {
  readonly type = NEWS_SOURCE_TYPES.RSS;
  private readonly logger = new Logger(RssFeedCollector.name);
  private readonly parser: Parser<Record<string, unknown>, RssItem>;

  constructor(private readonly config: ConfigService) {
    this.parser = new Parser({
      timeout: this.config.get<number>('news.collectTimeoutMs') ?? 30000,
      headers: {
        'User-Agent':
          this.config.get<string>('news.userAgent') ??
          'instagram-ai-brand-news-collector/1.0',
        Accept:
          'application/rss+xml, application/atom+xml, application/xml, text/xml, */*',
      },
    });
  }

  async collect(input: {
    name: string;
    feedUrl?: string | null;
    baseUrl?: string | null;
    ingestRole?: string | null;
  }): Promise<CollectFeedResult> {
    const feedUrl = (input.feedUrl || input.baseUrl || '').trim();
    if (!feedUrl) {
      throw new BadRequestException(
        `RSS source "${input.name}" requires feedUrl (or baseUrl as feed URL)`,
      );
    }

    try {
      assertSafePublicHttpUrl(feedUrl, 'feedUrl');
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'Unsafe feedUrl',
      );
    }

    this.logger.log(`Fetching RSS feed for ${input.name}: ${feedUrl}`);
    const timeoutMs = this.config.get<number>('news.collectTimeoutMs') ?? 30000;
    let xml: string;
    try {
      const fetched = await fetchSafePublicUrl(feedUrl, {
        timeoutMs,
        fieldLabel: 'feedUrl',
        headers: {
          'User-Agent':
            this.config.get<string>('news.userAgent') ??
            'instagram-ai-brand-news-collector/1.0',
        },
      });
      xml = fetched.bodyText;
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'Failed to fetch feedUrl',
      );
    }

    const feed = await this.parser.parseString(xml);
    const maxItems =
      this.config.get<number>('news.collectMaxItemsPerSource') ?? 10;
    const maxAgeDays = this.config.get<number>('news.collectMaxAgeDays') ?? 14;
    const discoveryOnly =
      (input.ingestRole ?? 'PUBLISHER').toUpperCase() === 'DISCOVERY';

    const items: CollectedNewsItem[] = [];
    const skipped: CollectFeedResult['skipped'] = [];

    for (const entry of feed.items.slice(0, maxItems)) {
      const mapped = this.mapItem(entry, maxAgeDays, discoveryOnly, skipped);
      if (mapped) {
        items.push(mapped);
      }
    }

    return {
      items,
      feedTitle: feed.title,
      skipped,
    };
  }

  private mapItem(
    entry: RssItem,
    maxAgeDays: number,
    discoveryOnly: boolean,
    skipped: CollectFeedResult['skipped'],
  ): CollectedNewsItem | null {
    const title = entry.title?.trim();
    if (!title) {
      this.skip(skipped, 'missing_title');
      return null;
    }

    const link = entry.link?.trim();
    if (!link) {
      this.skip(skipped, 'missing_link', 'no link field');
      return null;
    }

    let sourceUrl: string;
    let canonicalUrl: string;
    try {
      assertSafePublicHttpUrl(link, 'article link');
      sourceUrl = link;
      canonicalUrl = canonicalizeNewsUrl(link);
    } catch (error) {
      this.skip(
        skipped,
        'invalid_url',
        error instanceof Error ? error.message : 'invalid',
      );
      return null;
    }

    const publishedAt = parseDate(entry.isoDate || entry.pubDate);
    if (publishedAt && isOlderThanDays(publishedAt, maxAgeDays)) {
      this.skip(
        skipped,
        'too_old',
        `publishedAt older than ${maxAgeDays}d`,
      );
      return null;
    }

    // Metadata-only: prefer short snippet/summary. Never persist content:encoded HTML body.
    const rawSummary =
      entry.contentSnippet?.trim() ||
      entry.summary?.trim() ||
      undefined;
    const description = rawSummary
      ? stripHtml(rawSummary).slice(0, SUMMARY_MAX)
      : undefined;

    // Discovery feeds (aggregators): title + link + dates only.
    const summary = discoveryOnly ? undefined : description;

    return {
      title: title.slice(0, 500),
      description: summary,
      content: summary,
      sourceUrl,
      canonicalUrl,
      externalId: entry.guid?.trim() || undefined,
      author: entry.creator || entry.author || undefined,
      publishedAt,
      category: entry.categories?.[0],
      language: 'ko',
    };
  }

  private skip(
    skipped: CollectFeedResult['skipped'],
    reason: CollectSkipReason,
    detail?: string,
  ) {
    skipped.push({ reason, detail });
    this.logger.debug(
      `RSS skip reason=${reason}${detail ? ` detail=${detail}` : ''}`,
    );
  }
}

function parseDate(value?: string): Date | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function isOlderThanDays(date: Date, maxAgeDays: number): boolean {
  if (maxAgeDays <= 0) return false;
  const cutoff = Date.now() - maxAgeDays * 24 * 60 * 60 * 1000;
  return date.getTime() < cutoff;
}

function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}
