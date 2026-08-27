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

@Injectable()
export class NewsInputPreparer {
  constructor(private readonly config: ConfigService) {}

  prepare(news: News & { newsSource: NewsSource }): PreparedNewsInput {
    const maxChars =
      this.config.get<number>('analysis.maxContentChars') ?? 8000;
    const rawContent = news.content?.trim() || news.description?.trim() || '';
    const truncated = rawContent.length > maxChars;
    const content = truncated
      ? `${rawContent.slice(0, maxChars)}\n\n…[truncated]`
      : rawContent;

    const title = news.title.trim();
    const description = news.description?.trim() || '';
    const sourceName = news.newsSource.name;
    const sourceUrl = news.sourceUrl || '';
    const publishedAt = news.publishedAt
      ? news.publishedAt.toISOString()
      : '';

    /**
     * contentFingerprint fields:
     * title | description | content(raw, pre-truncate) | sourceId | sourceUrl | publishedAt
     * Changing any of these invalidates cached analysis reuse.
     */
    const fingerprint = createHash('sha256')
      .update(
        [
          title,
          description,
          news.content?.trim() || '',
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
