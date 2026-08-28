import { createHash } from 'crypto';
import { ConfigService } from '@nestjs/config';
import { TokenCryptoService } from '../../security/token-crypto.service';
import { buildInstagramPublishPayload } from './instagram-publish-payload';
import { PublishConfirmationService } from './publish-confirmation.service';
import { buildApprovalSnapshot } from './publication-fingerprint';

const content = {
  id: 'c1',
  version: 2,
  caption: 'AI 반도체 세액공제 확대',
  title: 'title',
  hashtags: ['반도체', 'news'],
  sourceName: 'BBC',
  sourceUrl: 'https://example.com/a',
  attributionRequired: true,
  attributionText: '출처: BBC',
  generationFingerprint: 'gen-fp',
  slides: [
    {
      id: 's1',
      order: 1,
      headline: 'H',
      subheadline: 'S',
      body: 'B',
      keyPoint: 'K',
    },
  ],
  images: [
    {
      id: 'img_r1',
      slideId: 's1',
      assetRole: 'RENDERED' as const,
      status: 'SUCCEEDED' as const,
      isLatest: true,
      createdAt: new Date(),
      storagePath: 'images/c1/s1/rendered_1.png',
      width: 1080,
      height: 1080,
    },
  ],
};

describe('Phase 10 payload + confirmation', () => {
  it('Preview caption fingerprint matches publish caption', () => {
    const snap = buildApprovalSnapshot(content as never);
    const payload = buildInstagramPublishPayload({
      publicationId: 'p1',
      content: content as never,
      approvedSnapshot: snap.final,
      approvalFingerprint: snap.fingerprint,
      aiGeneratedLabelEnabled: true,
      aiGeneratedLabelText: 'AI 생성 이미지',
    });
    expect(payload.caption).toContain('AI 반도체');
    expect(payload.caption).toContain('#반도체');
    expect(payload.sourceName).toBe('BBC');
    expect(payload.primaryRenderedImageId).toBe('img_r1');
    expect(payload.aiGeneratedLabelEnabled).toBe(true);
    expect(payload.captionFingerprint).toBe(
      createHash('sha256').update(payload.caption).digest('hex'),
    );
    // Second build must be identical (preview == publish)
    const again = buildInstagramPublishPayload({
      publicationId: 'p1',
      content: content as never,
      approvedSnapshot: snap.final,
      approvalFingerprint: snap.fingerprint,
      aiGeneratedLabelEnabled: true,
      aiGeneratedLabelText: 'AI 생성 이미지',
    });
    expect(again.caption).toBe(payload.caption);
    expect(again.primaryRenderedImageId).toBe(payload.primaryRenderedImageId);
    expect(again.captionFingerprint).toBe(payload.captionFingerprint);
  });

  it('confirmation token verifies and rejects stale/expired', () => {
    const config = {
      get: (k: string) => {
        if (k === 'instagram.confirmationTtlSeconds') return 60;
        if (k === 'tokenEncryptionKey') return 'a'.repeat(64);
        return undefined;
      },
    } as ConfigService;
    const crypto = new TokenCryptoService(config);
    const svc = new PublishConfirmationService(config, crypto);
    const snap = buildApprovalSnapshot(content as never);
    const payload = buildInstagramPublishPayload({
      publicationId: 'p1',
      content: content as never,
      approvedSnapshot: snap.final,
      approvalFingerprint: snap.fingerprint,
      aiGeneratedLabelEnabled: true,
      aiGeneratedLabelText: 'AI',
    });
    const issued = svc.issue({
      publicationId: 'p1',
      approvalFingerprint: payload.approvalFingerprint,
      captionFingerprint: payload.captionFingerprint,
    });
    expect(
      svc.verify(issued.token, {
        publicationId: 'p1',
        approvalFingerprint: payload.approvalFingerprint,
        captionFingerprint: payload.captionFingerprint,
        storedHash: issued.tokenHash,
        expiresAt: issued.expiresAt,
      }).ok,
    ).toBe(true);

    expect(
      svc.verify('invalid', {
        publicationId: 'p1',
        approvalFingerprint: payload.approvalFingerprint,
        captionFingerprint: payload.captionFingerprint,
        storedHash: issued.tokenHash,
        expiresAt: issued.expiresAt,
      }).ok,
    ).toBe(false);

    expect(
      svc.verify(issued.token, {
        publicationId: 'p1',
        approvalFingerprint: payload.approvalFingerprint,
        captionFingerprint: payload.captionFingerprint,
        storedHash: issued.tokenHash,
        expiresAt: new Date(Date.now() - 1000),
      }),
    ).toEqual({ ok: false, code: 'PUBLISH_CONFIRMATION_EXPIRED' });

    expect(
      svc.verify(issued.token, {
        publicationId: 'p1',
        approvalFingerprint: 'other',
        captionFingerprint: payload.captionFingerprint,
        storedHash: issued.tokenHash,
        expiresAt: issued.expiresAt,
      }),
    ).toEqual({ ok: false, code: 'PUBLISH_CONFIRMATION_STALE' });
  });
});
