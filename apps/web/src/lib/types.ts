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
