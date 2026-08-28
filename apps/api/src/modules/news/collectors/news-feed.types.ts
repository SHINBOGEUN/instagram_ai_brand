export type CollectSkipReason =
  | 'missing_title'
  | 'missing_link'
  | 'invalid_url'
  | 'too_old'
  | 'duplicate_url'
  | 'removed'
  | 'other';

export type CollectedNewsItem = {
  title: string;
  /** Short summary only — never full article HTML/body. */
  description?: string;
  /** Optional short analysis input; must remain a brief excerpt, not full article. */
  content?: string;
  /** Original article URL for attribution (unchanged). */
  sourceUrl: string;
  /** Normalized URL for dedupe. */
  canonicalUrl: string;
  /** RSS guid / provider article id when available. */
  externalId?: string;
  author?: string;
  publishedAt?: Date;
  category?: string;
  language?: string;
  /**
   * Intentionally unused for storage/provider input.
   * Article photos must not be downloaded or fed to image models.
   */
  imageUrl?: undefined;
};

export type CollectFeedResult = {
  items: CollectedNewsItem[];
  feedTitle?: string;
  skipped: Array<{ reason: CollectSkipReason; detail?: string }>;
};

export interface NewsFeedCollector {
  readonly type: string;
  collect(input: {
    name: string;
    feedUrl?: string | null;
    baseUrl?: string | null;
    configJson?: unknown;
    ingestRole?: string | null;
  }): Promise<CollectFeedResult>;
}
