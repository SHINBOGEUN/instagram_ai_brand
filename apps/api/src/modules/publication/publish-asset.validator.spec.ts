import { mkdirSync, writeFileSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { ConfigService } from '@nestjs/config';
import { StorageService } from '../../storage/storage.service';
import { PublishAssetValidator } from './publish-asset.validator';

describe('PublishAssetValidator', () => {
  const root = join(tmpdir(), `pub-asset-${Date.now()}`);
  const relative = 'images/c1/s1/rendered.png';

  beforeAll(() => {
    mkdirSync(join(root, 'images', 'c1', 's1'), { recursive: true });
    // minimal PNG header bytes
    writeFileSync(
      join(root, relative),
      Buffer.from([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00,
        0x0d,
      ]),
    );
  });

  function makeValidator() {
    const config = {
      get: (k: string) => {
        if (k === 'storage.root') return root;
        if (k === 'image.maxImageBytes') return 20 * 1024 * 1024;
        if (k === 'image.outputWidth') return 1080;
        if (k === 'image.outputHeight') return 1080;
        return undefined;
      },
    } as ConfigService;
    return new PublishAssetValidator(new StorageService(config), config);
  }

  const baseContent = {
    id: 'c1',
    version: 1,
    caption: 'hello',
    title: 't',
    hashtags: ['a'],
    sourceName: 'BBC',
    sourceUrl: 'https://example.com',
    attributionRequired: true,
    attributionText: '출처: BBC',
    generationFingerprint: 'g',
    slides: [
      {
        id: 's1',
        order: 1,
        headline: 'h',
        subheadline: null,
        body: null,
        keyPoint: null,
      },
    ],
    images: [
      {
        id: 'img1',
        slideId: 's1',
        assetRole: 'RENDERED' as const,
        status: 'SUCCEEDED' as const,
        isLatest: true,
        createdAt: new Date(),
        storagePath: relative,
        width: 1080,
        height: 1080,
      },
    ],
  };

  it('passes valid rendered assets', () => {
    expect(makeValidator().validateRenderedAssets(baseContent as never)).toEqual(
      { ok: true },
    );
  });

  it('blocks missing attribution', () => {
    const content = {
      ...baseContent,
      sourceName: null,
      attributionText: null,
      attributionRequired: true,
    };
    const result = makeValidator().validateRenderedAssets(content as never);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe('PUBLISH_BLOCKED_CONTENT_INVALID');
    }
  });

  it('blocks non-square image', () => {
    const content = {
      ...baseContent,
      images: [{ ...baseContent.images[0], width: 1080, height: 1350 }],
    };
    const result = makeValidator().validateRenderedAssets(content as never);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe('PUBLISH_BLOCKED_IMAGE_INVALID');
    }
  });

  it('blocks missing caption/title', () => {
    const content = { ...baseContent, caption: '', title: '' };
    const result = makeValidator().validateRenderedAssets(content as never);
    expect(result.ok).toBe(false);
  });

  it('blocks unsupported extension', () => {
    const content = {
      ...baseContent,
      images: [
        { ...baseContent.images[0], storagePath: 'images/c1/s1/rendered.gif' },
      ],
    };
    // still need a file at that path for size check — write one
    mkdirSync(join(root, 'images', 'c1', 's1'), { recursive: true });
    writeFileSync(join(root, 'images/c1/s1/rendered.gif'), Buffer.from([1, 2, 3]));
    const result = makeValidator().validateRenderedAssets(content as never);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe('PUBLISH_BLOCKED_IMAGE_INVALID');
    }
  });
});
