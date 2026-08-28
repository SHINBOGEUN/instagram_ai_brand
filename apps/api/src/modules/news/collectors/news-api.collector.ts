import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NEWS_SOURCE_TYPES } from '../news-source.types';
import { canonicalizeNewsUrl } from '../url-canonicalize';
import { assertSafePublicHttpUrl } from '../url-safety';
import {
  CollectedNewsItem,
  CollectFeedResult,
  CollectSkipReason,
  NewsFeedCollector,
} from './news-feed.types';

type NewsApiArticle = {
  title?: string | null;
  description?: string | null;
  content?: string | null;
  url?: string | null;
  author?: string | null;
  publishedAt?: string | null;
  source?: { name?: string | null; id?: string | null };
};

type NewsApiResponse = {
  status?: string;
  code?: string;
  message?: string;
  articles?: NewsApiArticle[];
};

type NewsApiConfig = {
  query?: string;
  country?: string;
  category?: string;
  language?: string;
  endpoint?: 'top-headlines' | 'everything';
};

const SUMMARY_MAX = 800;

@Injectable()
export class NewsApiCollector implements NewsFeedCollector {
  readonly type = NEWS_SOURCE_TYPES.NEWS_API;
  private readonly logger = new Logger(NewsApiCollector.name);

  constructor(private readonly config: ConfigService) {}

  async collect(input: {
    name: string;
    configJson?: unknown;
    ingestRole?: string | null;
  }): Promise<CollectFeedResult> {
    const apiKey = this.config.get<string>('news.newsApiKey')?.trim();
    if (!apiKey) {
      throw new ServiceUnavailableException(
        'NEWS_API_KEY is not configured. Set it in .env to use NEWS_API sources.',
      );
    }

    const cfg = normalizeConfig(input.configJson);
    const endpoint = cfg.endpoint ?? (cfg.query ? 'everything' : 'top-headlines');
    const base =
      this.config.get<string>('news.newsApiBaseUrl') ??
      'https://newsapi.org/v2';

    let apiBase: URL;
    try {
      apiBase = assertSafePublicHttpUrl(base, 'NEWS_API_BASE_URL');
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'Unsafe NewsAPI base URL',
      );
    }

    const url = new URL(`${apiBase.toString().replace(/\/$/, '')}/${endpoint}`);

    if (endpoint === 'everything') {
      if (!cfg.query?.trim()) {
        throw new BadRequestException(
          `NEWS_API source "${input.name}" requires configJson.query for everything endpoint`,
        );
      }
      url.searchParams.set('q', cfg.query.trim());
      url.searchParams.set('language', cfg.language ?? 'ko');
      url.searchParams.set('sortBy', 'publishedAt');
    } else {
      url.searchParams.set('country', cfg.country ?? 'kr');
      if (cfg.category) url.searchParams.set('category', cfg.category);
      if (cfg.query) url.searchParams.set('q', cfg.query);
    }

    const pageSize = Math.min(
      this.config.get<number>('news.collectMaxItemsPerSource') ?? 10,
      100,
    );
    url.searchParams.set('pageSize', String(pageSize));

    // Log pathname only — never API key or full query string with secrets.
    this.logger.log(
      `Fetching NewsAPI for ${input.name}: ${url.pathname} (plan-agnostic; check NewsAPI ToS for your key)`,
    );

    const timeoutMs = this.config.get<number>('news.collectTimeoutMs') ?? 30000;
    const response = await this.fetchOnce(url.toString(), apiKey, timeoutMs);

    if (response.status === 429) {
      throw new ServiceUnavailableException(
        `NewsAPI rate limited (429) for "${input.name}". No automatic retry — reduce collect frequency or upgrade plan per NewsAPI terms.`,
      );
    }

    const body = (await response.json()) as NewsApiResponse;
    if (!response.ok || body.status === 'error') {
      throw new ServiceUnavailableException(
        `NewsAPI error for "${input.name}": ${body.message || response.statusText}`,
      );
    }

    const maxAgeDays = this.config.get<number>('news.collectMaxAgeDays') ?? 14;
    const discoveryOnly =
      (input.ingestRole ?? 'PUBLISHER').toUpperCase() === 'DISCOVERY';

    const items: CollectedNewsItem[] = [];
    const skipped: CollectFeedResult['skipped'] = [];

    for (const article of body.articles ?? []) {
      const mapped = this.mapArticle(
        article,
        cfg.language ?? 'ko',
        maxAgeDays,
        discoveryOnly,
        skipped,
      );
      if (mapped) items.push(mapped);
    }

    return { items, skipped };
  }

  private async fetchOnce(
    url: string,
    apiKey: string,
    timeoutMs: number,
  ): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(url, {
        headers: {
          'X-Api-Key': apiKey,
          Accept: 'application/json',
          'User-Agent':
            this.config.get<string>('news.userAgent') ??
            'instagram-ai-brand-news-collector/1.0',
        },
        signal: controller.signal,
        redirect: 'error',
      });
    } finally {
      clearTimeout(timer);
    }
  }

  private mapArticle(
    article: NewsApiArticle,
    language: string,
    maxAgeDays: number,
    discoveryOnly: boolean,
    skipped: CollectFeedResult['skipped'],
  ): CollectedNewsItem | null {
    const title = article.title?.trim();
    if (!title || title === '[Removed]') {
      this.skip(skipped, title === '[Removed]' ? 'removed' : 'missing_title');
      return null;
    }

    const rawUrl = article.url?.trim();
    if (!rawUrl) {
      this.skip(skipped, 'missing_link');
      return null;
    }

    let sourceUrl: string;
    let canonicalUrl: string;
    try {
      assertSafePublicHttpUrl(rawUrl, 'article url');
      sourceUrl = rawUrl;
      canonicalUrl = canonicalizeNewsUrl(rawUrl);
    } catch (error) {
      this.skip(
        skipped,
        'invalid_url',
        error instanceof Error ? error.message : 'invalid',
      );
      return null;
    }

    const publishedAt = article.publishedAt
      ? new Date(article.publishedAt)
      : undefined;
    const safePublished =
      publishedAt && !Number.isNaN(publishedAt.getTime())
        ? publishedAt
        : undefined;

    if (safePublished && isOlderThanDays(safePublished, maxAgeDays)) {
      this.skip(skipped, 'too_old', `older than ${maxAgeDays}d`);
      return null;
    }

    // Prefer short description only — NewsAPI "content" is often truncated
    // paywall text; we still cap and never treat it as a full-article archive.
    const description = article.description
      ? article.description.trim().slice(0, SUMMARY_MAX)
      : undefined;
    const summary = discoveryOnly ? undefined : description;

    return {
      title: title.slice(0, 500),
      description: summary,
      content: summary,
      sourceUrl,
      canonicalUrl,
      externalId: article.source?.id
        ? `${article.source.id}:${canonicalUrl}`
        : undefined,
      author: article.author?.trim() || article.source?.name || undefined,
      publishedAt: safePublished,
      language,
    };
  }

  private skip(
    skipped: CollectFeedResult['skipped'],
    reason: CollectSkipReason,
    detail?: string,
  ) {
    skipped.push({ reason, detail });
    this.logger.debug(
      `NewsAPI skip reason=${reason}${detail ? ` detail=${detail}` : ''}`,
    );
  }
}

function isOlderThanDays(date: Date, maxAgeDays: number): boolean {
  if (maxAgeDays <= 0) return false;
  const cutoff = Date.now() - maxAgeDays * 24 * 60 * 60 * 1000;
  return date.getTime() < cutoff;
}

function normalizeConfig(value: unknown): NewsApiConfig {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }
  const raw = value as Record<string, unknown>;
  return {
    query: typeof raw.query === 'string' ? raw.query : undefined,
    country: typeof raw.country === 'string' ? raw.country : undefined,
    category: typeof raw.category === 'string' ? raw.category : undefined,
    language: typeof raw.language === 'string' ? raw.language : undefined,
    endpoint:
      raw.endpoint === 'everything' || raw.endpoint === 'top-headlines'
        ? raw.endpoint
        : undefined,
  };
}
