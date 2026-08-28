import { createHash } from 'crypto';
import { Content, ContentImage, ContentSlide } from '@prisma/client';

export type ContentForFingerprint = Pick<
  Content,
  | 'id'
  | 'version'
  | 'caption'
  | 'title'
  | 'hashtags'
  | 'sourceName'
  | 'sourceUrl'
  | 'attributionRequired'
  | 'attributionText'
  | 'generationFingerprint'
> & {
  slides: Array<
    Pick<
      ContentSlide,
      'id' | 'order' | 'headline' | 'subheadline' | 'body' | 'keyPoint'
    >
  >;
  images: Array<
    Pick<
      ContentImage,
      | 'id'
      | 'slideId'
      | 'assetRole'
      | 'status'
      | 'isLatest'
      | 'createdAt'
      | 'storagePath'
      | 'width'
      | 'height'
    >
  >;
};

export type FinalApprovalSnapshot = {
  contentId: string;
  contentVersion: number;
  generationFingerprint: string | null;
  approvalFingerprint: string;
  renderedImageIds: Record<string, string>;
  caption: string | null;
  hashtags: string[];
  sourceName: string | null;
  sourceUrl: string | null;
  approvedAt: string;
  approvedBy: string;
};

export type ApprovalSnapshot = {
  contentVersion: number;
  fingerprint: string;
  renderedSnapshot: Record<string, string>;
  final: Omit<FinalApprovalSnapshot, 'approvedAt' | 'approvedBy'>;
};

export function buildRenderedSnapshot(
  content: ContentForFingerprint,
): Record<string, string> {
  const snapshot: Record<string, string> = {};
  for (const image of content.images) {
    if (
      image.assetRole === 'RENDERED' &&
      image.isLatest &&
      image.status === 'SUCCEEDED' &&
      image.slideId
    ) {
      snapshot[image.slideId] = image.id;
    }
  }
  return snapshot;
}

export function buildApprovalFingerprint(content: ContentForFingerprint): string {
  const rendered = buildRenderedSnapshot(content);
  const slides = [...content.slides].sort((a, b) => a.order - b.order);
  const payload = [
    `contentId=${content.id}`,
    `version=${content.version}`,
    `generationFingerprint=${content.generationFingerprint ?? ''}`,
    `title=${content.title ?? ''}`,
    `caption=${content.caption ?? ''}`,
    `hashtags=${(content.hashtags ?? []).join(',')}`,
    `sourceName=${content.sourceName ?? ''}`,
    `sourceUrl=${content.sourceUrl ?? ''}`,
    `attributionRequired=${content.attributionRequired}`,
    `attributionText=${content.attributionText ?? ''}`,
    ...slides.map(
      (s) =>
        `slide:${s.id}:${s.order}:${s.headline ?? ''}|${s.subheadline ?? ''}|${s.body ?? ''}|${s.keyPoint ?? ''}`,
    ),
    ...Object.keys(rendered)
      .sort()
      .map((slideId) => `rendered:${slideId}=${rendered[slideId]}`),
  ].join('\n');

  return createHash('sha256').update(payload).digest('hex');
}

export function buildApprovalSnapshot(
  content: ContentForFingerprint,
): ApprovalSnapshot {
  const renderedSnapshot = buildRenderedSnapshot(content);
  const fingerprint = buildApprovalFingerprint(content);
  return {
    contentVersion: content.version,
    fingerprint,
    renderedSnapshot,
    final: {
      contentId: content.id,
      contentVersion: content.version,
      generationFingerprint: content.generationFingerprint ?? null,
      approvalFingerprint: fingerprint,
      renderedImageIds: renderedSnapshot,
      caption: content.caption ?? null,
      hashtags: content.hashtags ?? [],
      sourceName: content.sourceName ?? null,
      sourceUrl: content.sourceUrl ?? null,
    },
  };
}

export function finalizeApprovalSnapshot(
  snapshot: ApprovalSnapshot,
  approvedBy: string,
  approvedAt = new Date(),
): FinalApprovalSnapshot {
  return {
    ...snapshot.final,
    approvedAt: approvedAt.toISOString(),
    approvedBy,
  };
}
