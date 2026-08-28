import { createHash, createHmac, randomBytes, timingSafeEqual } from 'crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TokenCryptoService } from '../../security/token-crypto.service';

export type ConfirmationClaims = {
  publicationId: string;
  approvalFingerprint: string;
  captionFingerprint: string;
  exp: number;
  nonce: string;
};

/**
 * Short-lived publish confirmation tokens (HMAC).
 * Plaintext token is returned once to the client; only a hash is stored in DB.
 * Never log the raw token.
 */
@Injectable()
export class PublishConfirmationService {
  constructor(
    private readonly config: ConfigService,
    private readonly crypto: TokenCryptoService,
  ) {}

  ttlSeconds(): number {
    return (
      this.config.get<number>('instagram.confirmationTtlSeconds') ?? 10 * 60
    );
  }

  issue(claims: Omit<ConfirmationClaims, 'exp' | 'nonce'>): {
    token: string;
    tokenHash: string;
    expiresAt: Date;
  } {
    const exp = Math.floor(Date.now() / 1000) + this.ttlSeconds();
    const nonce = randomBytes(8).toString('base64url');
    const payload = `${claims.publicationId}.${claims.approvalFingerprint}.${claims.captionFingerprint}.${exp}.${nonce}`;
    const sig = createHmac('sha256', this.crypto.signingKey())
      .update(payload)
      .digest('base64url');
    const token = Buffer.from(`${payload}.${sig}`).toString('base64url');
    const tokenHash = this.hashToken(token);
    return {
      token,
      tokenHash,
      expiresAt: new Date(exp * 1000),
    };
  }

  verify(
    token: string,
    expected: {
      publicationId: string;
      approvalFingerprint: string;
      captionFingerprint: string;
      storedHash: string | null;
      expiresAt: Date | null;
    },
  ): { ok: true } | { ok: false; code: string } {
    if (!token?.trim()) {
      return { ok: false, code: 'PUBLISH_CONFIRMATION_MISSING' };
    }
    if (!expected.storedHash || !expected.expiresAt) {
      return { ok: false, code: 'PUBLISH_CONFIRMATION_NOT_ISSUED' };
    }
    if (expected.expiresAt.getTime() < Date.now()) {
      return { ok: false, code: 'PUBLISH_CONFIRMATION_EXPIRED' };
    }
    const hash = this.hashToken(token);
    const a = Buffer.from(hash);
    const b = Buffer.from(expected.storedHash);
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      return { ok: false, code: 'PUBLISH_CONFIRMATION_INVALID' };
    }

    try {
      const decoded = Buffer.from(token, 'base64url').toString('utf8');
      const parts = decoded.split('.');
      if (parts.length !== 6) {
        return { ok: false, code: 'PUBLISH_CONFIRMATION_INVALID' };
      }
      const [publicationId, approvalFp, captionFp, expStr, nonce, sig] = parts;
      const payload = `${publicationId}.${approvalFp}.${captionFp}.${expStr}.${nonce}`;
      const expectedSig = createHmac('sha256', this.crypto.signingKey())
        .update(payload)
        .digest('base64url');
      const sa = Buffer.from(sig);
      const sb = Buffer.from(expectedSig);
      if (sa.length !== sb.length || !timingSafeEqual(sa, sb)) {
        return { ok: false, code: 'PUBLISH_CONFIRMATION_INVALID' };
      }
      if (publicationId !== expected.publicationId) {
        return { ok: false, code: 'PUBLISH_CONFIRMATION_INVALID' };
      }
      if (approvalFp !== expected.approvalFingerprint) {
        return { ok: false, code: 'PUBLISH_CONFIRMATION_STALE' };
      }
      if (captionFp !== expected.captionFingerprint) {
        return { ok: false, code: 'PUBLISH_CONFIRMATION_STALE' };
      }
      if (parseInt(expStr, 10) * 1000 < Date.now()) {
        return { ok: false, code: 'PUBLISH_CONFIRMATION_EXPIRED' };
      }
      return { ok: true };
    } catch {
      return { ok: false, code: 'PUBLISH_CONFIRMATION_INVALID' };
    }
  }

  hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }
}
