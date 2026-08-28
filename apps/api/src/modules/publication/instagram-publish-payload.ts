import { createHash } from 'crypto';
import { ContentForFingerprint, FinalApprovalSnapshot } from './publication-fingerprint';

export type InstagramPublishPayload = {
  publicationId: string;
  contentId: string;
  contentVersion: number;
  generationFingerprint: string | null;
  approvalFingerprint: string;
  /** Final caption string sent to Instagram (caption + hashtags as applicable) */
  caption: string;
  captionFingerprint: string;
  hashtags: string[];
  sourceName: string | null;
  sourceUrl: string | null;
  attributionText: string | null;
  aiGeneratedLabelEnabled: boolean;
  aiGeneratedLabelText: string;
  renderedImages: Array<{
    imageId: string;
    slideId: string;
    storagePath: string;
    width: number | null;
    height: number | null;
    order: number;
  }>;
  /** Primary image for single-image posts */
  primaryRenderedImageId: string | null;
  previewSnapshot: {
    publicationId: string;
    contentId: string;
    contentVersion: number;
    generationFingerprint: string | null;
    renderedImageId: string | null;
    captionFingerprint: string;
    aiGeneratedLabel: boolean;
    sourceName: string | null;
    sourceUrl: string | null;
    createdAt: string;
  };
};

export type BuildPayloadInput = {
  publicationId: string;
  content: ContentForFingerprint;
  approvedSnapshot: FinalApprovalSnapshot | Partial<FinalApprovalSnapshot> | null;
  approvalFingerprint: string;
  aiGeneratedLabelEnabled: boolean;
  aiGeneratedLabelText: string;
};

/**
 * Single source of truth for Final Preview AND actual Instagram publish.
 * Preview and Graph publish must both use this builder.
 */
export function buildInstagramPublishPayload(
  input: BuildPayloadInput,
): InstagramPublishPayload {
  const { content, approvedSnapshot: snap } = input;
  const captionBase = (
    snap?.caption ??
    content.caption ??
    content.title ??
    ''
  ).trim();
  const hashtags = Array.isArray(snap?.hashtags)
    ? snap!.hashtags!
    : content.hashtags ?? [];
  const tagLine = hashtags
    .map((h) => (h.startsWith('#') ? h : `#${h}`))
    .join(' ');
  const caption =
    tagLine && !captionBase.includes('#')
      ? `${captionBase}\n\n${tagLine}`.trim()
      : captionBase;

  const sourceName = snap?.sourceName ?? content.sourceName ?? null;
  const sourceUrl = snap?.sourceUrl ?? content.sourceUrl ?? null;
  const attributionText = content.attributionText ?? null;

  const renderedImages = content.slides
    .slice()
    .sort((a, b) => a.order - b.order)
    .map((slide) => {
      const img = content.images.find(
        (i) =>
          i.slideId === slide.id &&
          i.assetRole === 'RENDERED' &&
          i.isLatest &&
          i.status === 'SUCCEEDED' &&
          i.storagePath,
      );
      if (!img?.storagePath) return null;
      return {
        imageId: img.id,
        slideId: slide.id,
        storagePath: img.storagePath,
        width: img.width ?? null,
        height: img.height ?? null,
        order: slide.order,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const primary = renderedImages[0] ?? null;
  const captionFingerprint = createHash('sha256')
    .update(caption)
    .digest('hex');

  const createdAt = new Date().toISOString();
  return {
    publicationId: input.publicationId,
    contentId: content.id,
    contentVersion: content.version,
    generationFingerprint: content.generationFingerprint ?? null,
    approvalFingerprint: input.approvalFingerprint,
    caption,
    captionFingerprint,
    hashtags,
    sourceName,
    sourceUrl,
    attributionText,
    aiGeneratedLabelEnabled: input.aiGeneratedLabelEnabled,
    aiGeneratedLabelText: input.aiGeneratedLabelText,
    renderedImages,
    primaryRenderedImageId: primary?.imageId ?? null,
    previewSnapshot: {
      publicationId: input.publicationId,
      contentId: content.id,
      contentVersion: content.version,
      generationFingerprint: content.generationFingerprint ?? null,
      renderedImageId: primary?.imageId ?? null,
      captionFingerprint,
      aiGeneratedLabel: input.aiGeneratedLabelEnabled,
      sourceName,
      sourceUrl,
      createdAt,
    },
  };
}
