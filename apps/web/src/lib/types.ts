export type NewsStatus =
  | "COLLECTED"
  | "DEDUPED"
  | "ANALYZED"
  | "REJECTED"
  | "ARCHIVED";

export type NewsSource = {
  id: string;
  name: string;
  type: string;
  baseUrl: string | null;
  feedUrl?: string | null;
  configJson?: Record<string, unknown> | null;
  ingestRole?: string;
  policyNote?: string | null;
  termsUrl?: string | null;
  attributionRequired?: boolean;
  pollIntervalMinutes?: number;
  lastCollectedAt?: string | null;
  lastCollectError?: string | null;
  lastCollectInserted?: number;
  lastCollectSkipped?: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type NewsItem = {
  id: string;
  title: string;
  description: string | null;
  content: string | null;
  sourceUrl: string | null;
  author: string | null;
  publishedAt: string | null;
  category: string | null;
  language: string;
  imageUrl: string | null;
  status: NewsStatus;
  collectedAt: string;
  createdAt: string;
  updatedAt: string;
  sourceId: string;
  newsSource: NewsSource;
};

export const NEWS_STATUSES: NewsStatus[] = [
  "COLLECTED",
  "DEDUPED",
  "ANALYZED",
  "REJECTED",
  "ARCHIVED",
];
