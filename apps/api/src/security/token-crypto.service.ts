import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'crypto';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/**
 * Encrypts secrets at rest (e.g. Instagram tokens). Never logs plaintext.
 * Key: TOKEN_ENCRYPTION_KEY — 32-byte hex or any string (hashed to 32 bytes).
 */
@Injectable()
export class TokenCryptoService {
  private readonly logger = new Logger(TokenCryptoService.name);

  constructor(private readonly config: ConfigService) {}

  private keyBytes(): Buffer | null {
    const raw =
      this.config.get<string>('tokenEncryptionKey') ??
      process.env.TOKEN_ENCRYPTION_KEY ??
      '';
    if (!raw || raw.includes('replace_with')) {
      return null;
    }
    if (/^[0-9a-fA-F]{64}$/.test(raw)) {
      return Buffer.from(raw, 'hex');
    }
    return createHash('sha256').update(raw).digest();
  }

  isConfigured(): boolean {
    return this.keyBytes() !== null;
  }

  encrypt(plaintext: string): string {
    const key = this.keyBytes();
    if (!key) {
      throw new Error('TOKEN_ENCRYPTION_KEY is not configured');
    }
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    const enc = Buffer.concat([
      cipher.update(plaintext, 'utf8'),
      cipher.final(),
    ]);
    const tag = cipher.getAuthTag();
    return `enc:v1:${iv.toString('base64url')}:${tag.toString('base64url')}:${enc.toString('base64url')}`;
  }

  /**
   * Decrypts enc:v1:... values; returns plaintext tokens unchanged.
   * Never throws the secret in the error message.
   */
  decryptMaybe(value: string | undefined | null): string | undefined {
    if (!value) return undefined;
    if (!value.startsWith('enc:v1:')) return value;
    const key = this.keyBytes();
    if (!key) {
      this.logger.warn('Encrypted token present but TOKEN_ENCRYPTION_KEY missing');
      throw new Error('Cannot decrypt token: encryption key not configured');
    }
    try {
      const parts = value.split(':');
      if (parts.length !== 5) throw new Error('bad format');
      const iv = Buffer.from(parts[2], 'base64url');
      const tag = Buffer.from(parts[3], 'base64url');
      const data = Buffer.from(parts[4], 'base64url');
      const decipher = createDecipheriv('aes-256-gcm', key, iv);
      decipher.setAuthTag(tag);
      return Buffer.concat([decipher.update(data), decipher.final()]).toString(
        'utf8',
      );
    } catch {
      throw new Error('Token decryption failed');
    }
  }

  /** HMAC key material for signed public image URLs */
  signingKey(): Buffer {
    const key = this.keyBytes();
    if (key) return key;
    const fallback =
      this.config.get<string>('storage.signingSecret') ??
      process.env.STORAGE_SIGNING_SECRET ??
      'dev-only-storage-signing-secret';
    return createHash('sha256').update(fallback).digest();
  }
}
