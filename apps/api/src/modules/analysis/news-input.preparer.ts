import { createHash } from 'crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { News, NewsSource } from '@prisma/client';

export type PreparedNewsInput = {
  title: string;
  description: string;
  content: string;
  sourceName: string;
  sourceUrl: string;
  publishedAt: string;
  truncated: boolean;
  fingerprint: string;
};

/** Hard cap for text sent to the LLM — never full-article archives. */
const DEFAULT_LLM_SUMMARY_CHARS = 800;

@Injectable()
export class NewsInputPreparer {
  constructor(private readonly config: ConfigService) {}

  prepare(news: News & { newsSource: NewsSource }): PreparedNewsInput {
    const maxChars =
      this.config.get<number>('analysis.maxLlmSummaryChars') ??
      this.config.get<number>('analysis.maxContentChars') ??
      DEFAULT_LLM_SUMMARY_CHARS;

    // Prefer short description; never send image URLs or HTML bodies to the model.
    const rawSummary =
      news.description?.trim() ||
      news.content?.trim() ||
      '';
    const truncated = rawSummary.length > maxChars;
    const content = truncated
      ? `${rawSummary.slice(0, maxChars)}\n\n…[truncated for analysis; full article is not stored]`
      : rawSummary;

    const title = news.title.trim();
    const description = (news.description?.trim() || '').slice(0, maxChars);
    const sourceName = resolveAttributionName(news);
    const sourceUrl = news.sourceUrl || '';
    const publishedAt = news.publishedAt
      ? news.publishedAt.toISOString()
      : '';

    /**
     * contentFingerprint fields:
     * title | description | content(raw, pre-truncate) | sourceId | sourceUrl | publishedAt
     */
    const fingerprint = createHash('sha256')
      .update(
        [
          title,
          description,
          (news.content?.trim() || '').slice(0, maxChars),
          news.sourceId,
          sourceUrl,
          publishedAt,
        ].join('\n'),
      )
      .digest('hex');

    return {
      title,
      description,
      content,
      sourceName,
      sourceUrl,
      publishedAt,
      truncated,
      fingerprint,
    };
  }

  renderTemplate(template: string, values: Record<string, string>): string {
    return template.replace(/\{\{(\w+)\}\}/g, (_, key: string) => {
      return values[key] ?? '';
    });
  }
}

function resolveAttributionName(news: News & { newsSource: NewsSource }): string {
  const role = (news.newsSource.ingestRole || 'PUBLISHER').toUpperCase();
  if (role === 'DISCOVERY' && news.sourceUrl) {
    try {
      const host = new URL(news.sourceUrl).hostname.replace(/^www\./, '');
      if (host) {
        return host;
      }
    } catch {
      // fall through
    }
  }
  return news.newsSource.name;
}
