export const NEWS_SOURCE_TYPES = {
  MANUAL: 'MANUAL',
  RSS: 'RSS',
  NEWS_API: 'NEWS_API',
} as const;

export type NewsSourceType =
  (typeof NEWS_SOURCE_TYPES)[keyof typeof NEWS_SOURCE_TYPES];

export function isCollectableSourceType(type: string): boolean {
  return type === NEWS_SOURCE_TYPES.RSS || type === NEWS_SOURCE_TYPES.NEWS_API;
}
