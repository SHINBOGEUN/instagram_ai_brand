import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  assertSafePublicHttpsUrl,
  assertSafePublicHttpUrl,
} from '../../security/url-safety';
import type { CheckResult } from './instagram-preflight-report';
import { GRAPH_FETCH, type GraphFetch } from './instagram/instagram-graph.client';

export type ImageUrlProbeResult = {
  ok: boolean;
  https: CheckResult;
  publiclyReachable: CheckResult;
  httpStatusOk: CheckResult;
  contentTypeOk: CheckResult;
  formatOk: CheckResult;
  dimensionsOk: CheckResult;
  sizeOk: CheckResult;
  /** Aggregated for checklist publicHttpsImageUrl */
  publicHttpsImageUrl: CheckResult;
  imageFormat: CheckResult;
  imageSize: CheckResult;
  detail: string;
  contentType: string | null;
  format: 'png' | 'jpeg' | null;
  width: number | null;
  height: number | null;
  bytes: number;
  finalUrlHost: string;
};

const DEFAULT_MAX_REDIRECTS = 3;

@Injectable()
export class PublicImageUrlPreflightService {
  private readonly logger = new Logger(PublicImageUrlPreflightService.name);

  constructor(
    private readonly config: ConfigService,
    @Optional() @Inject(GRAPH_FETCH) private readonly fetchImpl?: GraphFetch,
  ) {}

  private get fetchFn(): GraphFetch {
    return this.fetchImpl ?? fetch;
  }

  /**
   * Probe a candidate Instagram image_url with SSRF guards.
   * Never logs full URL query strings that may contain tokens.
   */
  async probe(
    rawUrl: string,
    options?: {
      expectedWidth?: number;
      expectedHeight?: number;
      requireHttps?: boolean;
      maxBytes?: number;
      timeoutMs?: number;
    },
  ): Promise<ImageUrlProbeResult> {
    const requireHttps = options?.requireHttps !== false;
    const maxBytes =
      options?.maxBytes ??
      this.config.get<number>('image.maxImageBytes') ??
      20 * 1024 * 1024;
    const timeoutMs = options?.timeoutMs ?? 15000;
    const expectedW =
      options?.expectedWidth ??
      this.config.get<number>('image.outputWidth') ??
      1080;
    const expectedH =
      options?.expectedHeight ??
      this.config.get<number>('image.outputHeight') ??
      1080;

    const fail = (detail: string, partial?: Partial<ImageUrlProbeResult>): ImageUrlProbeResult => ({
      ok: false,
      https: 'FAIL',
      publiclyReachable: 'FAIL',
      httpStatusOk: 'FAIL',
      contentTypeOk: 'FAIL',
      formatOk: 'FAIL',
      dimensionsOk: 'FAIL',
      sizeOk: 'FAIL',
      publicHttpsImageUrl: 'FAIL',
      imageFormat: 'FAIL',
      imageSize: 'FAIL',
      detail,
      contentType: null,
      format: null,
      width: null,
      height: null,
      bytes: 0,
      finalUrlHost: '(n/a)',
      ...partial,
    });

    let startUrl: URL;
    try {
      startUrl = requireHttps
        ? assertSafePublicHttpsUrl(rawUrl, 'image_url')
        : assertSafePublicHttpUrl(rawUrl, 'image_url');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'invalid url';
      const httpsFail = /https/i.test(msg) && !/localhost|private/i.test(msg);
      return fail(msg, {
        https: httpsFail || requireHttps ? 'FAIL' : 'PASS',
      });
    }

    const https: CheckResult =
      startUrl.protocol === 'https:' ? 'PASS' : 'FAIL';

    try {
      const fetched = await this.fetchWithSsrfGuards(
        startUrl.toString(),
        timeoutMs,
        maxBytes,
      );
      const contentType = fetched.contentType;
      const buffer = fetched.body;
      const host = safeHost(fetched.finalUrl);

      const httpStatusOk: CheckResult = fetched.status === 200 ? 'PASS' : 'FAIL';
      const ct = (contentType ?? '').toLowerCase();
      const contentTypeOk: CheckResult = ct.startsWith('image/')
        ? 'PASS'
        : 'FAIL';

      const format = detectImageFormat(buffer, ct);
      const formatOk: CheckResult =
        format === 'png' || format === 'jpeg' ? 'PASS' : 'FAIL';

      const dims = readImageDimensions(buffer, format);
      const sizeOk: CheckResult =
        buffer.byteLength > 0 && buffer.byteLength <= maxBytes ? 'PASS' : 'FAIL';

      let dimensionsOk: CheckResult = 'FAIL';
      if (dims) {
        const square = dims.width === dims.height;
        const near =
          Math.abs(dims.width - expectedW) <= 32 &&
          Math.abs(dims.height - expectedH) <= 32;
        dimensionsOk = square && near ? 'PASS' : square ? 'PASS' : 'FAIL';
        // Prefer exact 1:1; soft-pass square even if not exactly 1080 if within soft band already
        if (square && (near || (dims.width >= 320 && dims.width <= 1440))) {
          dimensionsOk = 'PASS';
        }
      }

      const publiclyReachable: CheckResult =
        httpStatusOk === 'PASS' ? 'PASS' : 'FAIL';

      const publicHttpsImageUrl: CheckResult =
        https === 'PASS' && publiclyReachable === 'PASS' ? 'PASS' : 'FAIL';
      const imageFormat: CheckResult =
        formatOk === 'PASS' && contentTypeOk === 'PASS' ? 'PASS' : 'FAIL';
      const imageSize: CheckResult =
        sizeOk === 'PASS' && dimensionsOk === 'PASS' ? 'PASS' : 'FAIL';

      const ok =
        publicHttpsImageUrl === 'PASS' &&
        imageFormat === 'PASS' &&
        imageSize === 'PASS';

      return {
        ok,
        https,
        publiclyReachable,
        httpStatusOk,
        contentTypeOk,
        formatOk,
        dimensionsOk,
        sizeOk,
        publicHttpsImageUrl,
        imageFormat,
        imageSize,
        detail: ok
          ? `reachable host=${host} ${format} ${dims?.width ?? '?'}x${dims?.height ?? '?'} ${buffer.byteLength}b`
          : `probe incomplete host=${host} status=${fetched.status} ct=${ct || '(none)'} format=${format ?? '(unknown)'}`,
        contentType,
        format,
        width: dims?.width ?? null,
        height: dims?.height ?? null,
        bytes: buffer.byteLength,
        finalUrlHost: host,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'probe failed';
      this.logger.warn(`Image URL probe failed: ${msg.slice(0, 160)}`);
      return fail(msg, { https });
    }
  }

  /**
   * Config-only check when no sample image is available (no network).
   */
  assessPublicBaseConfig(): {
    publicHttpsImageUrl: CheckResult;
    detail: string;
    host: string;
  } {
    const driver = (
      this.config.get<string>('storage.driver') ?? 'local'
    ).toLowerCase();
    const publicBase = (
      this.config.get<string>(
        driver === 's3' ? 'storage.s3.publicBaseUrl' : 'storage.publicBaseUrl',
      ) ??
      this.config.get<string>('storage.publicBaseUrl') ??
      ''
    ).trim();

    if (!publicBase) {
      return {
        publicHttpsImageUrl: 'FAIL',
        detail: 'STORAGE_PUBLIC_BASE_URL unset',
        host: '(unset)',
      };
    }

    try {
      const u = assertSafePublicHttpsUrl(publicBase, 'STORAGE_PUBLIC_BASE_URL');
      return {
        publicHttpsImageUrl: 'PASS',
        detail: `https public base host=${u.host} (config only — probe a sample image for reachability)`,
        host: u.host,
      };
    } catch (err) {
      return {
        publicHttpsImageUrl: 'FAIL',
        detail: err instanceof Error ? err.message : 'invalid public base',
        host: '(invalid)',
      };
    }
  }

  private async fetchWithSsrfGuards(
    rawUrl: string,
    timeoutMs: number,
    maxBytes: number,
  ): Promise<{
    status: number;
    contentType: string | null;
    body: Buffer;
    finalUrl: string;
  }> {
    let current = assertSafePublicHttpsUrl(rawUrl, 'image_url').toString();

    for (let hop = 0; hop <= DEFAULT_MAX_REDIRECTS; hop += 1) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      let response: Response;
      try {
        response = await this.fetchFn(current, {
          method: 'GET',
          redirect: 'manual',
          signal: controller.signal,
          headers: { Accept: 'image/png,image/jpeg,image/*,*/*;q=0.8' },
        });
      } finally {
        clearTimeout(timer);
      }

      if ([301, 302, 303, 307, 308].includes(response.status)) {
        const location = response.headers.get('location');
        if (!location) {
          throw new Error('image_url redirect missing Location');
        }
        const next = new URL(location, current).toString();
        assertSafePublicHttpsUrl(next, 'image_url redirect');
        current = next;
        continue;
      }

      const buffer = Buffer.from(await response.arrayBuffer());
      if (buffer.byteLength > maxBytes) {
        throw new Error(`image_url response exceeds ${maxBytes} bytes`);
      }

      return {
        status: response.status,
        contentType: response.headers.get('content-type'),
        body: buffer,
        finalUrl: current,
      };
    }

    throw new Error(`image_url exceeded max redirects (${DEFAULT_MAX_REDIRECTS})`);
  }
}

function safeHost(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return '(invalid)';
  }
}

function detectImageFormat(
  buffer: Buffer,
  contentType: string,
): 'png' | 'jpeg' | null {
  if (buffer.length >= 8) {
    if (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    ) {
      return 'png';
    }
    if (buffer[0] === 0xff && buffer[1] === 0xd8) {
      return 'jpeg';
    }
  }
  const ct = contentType.toLowerCase();
  if (ct.includes('png')) return 'png';
  if (ct.includes('jpeg') || ct.includes('jpg')) return 'jpeg';
  return null;
}

function readImageDimensions(
  buffer: Buffer,
  format: 'png' | 'jpeg' | null,
): { width: number; height: number } | null {
  if (format === 'png' && buffer.length >= 24) {
    // IHDR after 8-byte signature + 4 length + 4 type
    const width = buffer.readUInt32BE(16);
    const height = buffer.readUInt32BE(20);
    if (width > 0 && height > 0) return { width, height };
  }
  if (format === 'jpeg') {
    return readJpegDimensions(buffer);
  }
  return null;
}

function readJpegDimensions(buffer: Buffer): { width: number; height: number } | null {
  let i = 2;
  while (i < buffer.length - 9) {
    if (buffer[i] !== 0xff) break;
    const marker = buffer[i + 1];
    const len = buffer.readUInt16BE(i + 2);
    // SOF0 / SOF2
    if (marker === 0xc0 || marker === 0xc2) {
      const height = buffer.readUInt16BE(i + 5);
      const width = buffer.readUInt16BE(i + 7);
      if (width > 0 && height > 0) return { width, height };
      return null;
    }
    i += 2 + len;
  }
  return null;
}
