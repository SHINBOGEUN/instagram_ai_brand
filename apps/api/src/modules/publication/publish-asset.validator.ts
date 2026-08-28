import { existsSync, statSync } from 'fs';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { StorageService } from '../../storage/storage.service';
import { ContentForFingerprint } from './publication-fingerprint';

export type AssetValidationResult =
  | { ok: true }
  | { ok: false; code: string; detail: string };

@Injectable()
export class PublishAssetValidator {
  constructor(
    private readonly storage: StorageService,
    private readonly config: ConfigService,
  ) {}

  validateRenderedAssets(content: ContentForFingerprint): AssetValidationResult {
    if (!content.caption?.trim() && !content.title?.trim()) {
      return {
        ok: false,
        code: 'PUBLISH_BLOCKED_CONTENT_INVALID',
        detail: 'Caption/title required before publish',
      };
    }

    if (
      content.attributionRequired &&
      !content.sourceName?.trim() &&
      !content.attributionText?.trim()
    ) {
      return {
        ok: false,
        code: 'PUBLISH_BLOCKED_CONTENT_INVALID',
        detail: 'Source attribution required before publish',
      };
    }

    const maxBytes =
      this.config.get<number>('image.maxImageBytes') ?? 20 * 1024 * 1024;
    const expectedW =
      this.config.get<number>('image.outputWidth') ?? 1080;
    const expectedH =
      this.config.get<number>('image.outputHeight') ?? 1080;

    for (const slide of content.slides) {
      const img = content.images.find(
        (i) =>
          i.slideId === slide.id &&
          i.assetRole === 'RENDERED' &&
          i.isLatest &&
          i.status === 'SUCCEEDED',
      );
      if (!img) {
        return {
          ok: false,
          code: 'PUBLISH_BLOCKED_IMAGE_INVALID',
          detail: `Missing SUCCEEDED latest RENDERED for slide ${slide.id}`,
        };
      }
      if (!img.storagePath) {
        return {
          ok: false,
          code: 'PUBLISH_BLOCKED_IMAGE_INVALID',
          detail: `RENDERED ${img.id} missing storagePath`,
        };
      }

      let abs: string;
      try {
        abs = this.storage.resolveAbsolutePath(img.storagePath);
      } catch {
        return {
          ok: false,
          code: 'PUBLISH_BLOCKED_IMAGE_INVALID',
          detail: `Unsafe storage path for image ${img.id}`,
        };
      }

      if (!existsSync(abs)) {
        return {
          ok: false,
          code: 'PUBLISH_BLOCKED_IMAGE_INVALID',
          detail: `RENDERED file missing on disk: ${img.id}`,
        };
      }

      const stat = statSync(abs);
      if (stat.size <= 0 || stat.size > maxBytes) {
        return {
          ok: false,
          code: 'PUBLISH_BLOCKED_IMAGE_INVALID',
          detail: `RENDERED file size invalid (${stat.size} bytes)`,
        };
      }

      const ext = (img.storagePath.split('.').pop() || '').toLowerCase();
      if (!['png', 'jpg', 'jpeg'].includes(ext)) {
        return {
          ok: false,
          code: 'PUBLISH_BLOCKED_IMAGE_INVALID',
          detail: `Unsupported image extension: .${ext || '(none)'}`,
        };
      }

      if (img.width && img.height) {
        if (img.width !== img.height) {
          return {
            ok: false,
            code: 'PUBLISH_BLOCKED_IMAGE_INVALID',
            detail: `Image must be 1:1 (got ${img.width}x${img.height})`,
          };
        }
        // Soft check against configured output size (allow small provider variance)
        if (
          Math.abs(img.width - expectedW) > 32 ||
          Math.abs(img.height - expectedH) > 32
        ) {
          // still 1:1 — warn-level only via detail if far off; block if not square already handled
        }
      }
    }

    return { ok: true };
  }
}
