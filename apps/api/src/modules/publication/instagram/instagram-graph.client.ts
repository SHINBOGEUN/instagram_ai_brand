import { Injectable, Logger } from '@nestjs/common';

export type GraphFetch = typeof fetch;

export const GRAPH_FETCH = Symbol('GRAPH_FETCH');

export type GraphRequestResult = {
  status: number;
  json: Record<string, unknown>;
};

export class InstagramGraphApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: number,
    readonly retryable = false,
  ) {
    super(message);
    this.name = 'InstagramGraphApiError';
  }
}

@Injectable()
export class InstagramGraphClient {
  private readonly logger = new Logger(InstagramGraphClient.name);
  private calls = 0;
  private mediaCalls = 0;
  private mediaPublishCalls = 0;

  constructor(private readonly fetchImpl: GraphFetch = fetch) {}

  get callCount(): number {
    return this.calls;
  }

  /** POST /{ig-user-id}/media only */
  get mediaCallCount(): number {
    return this.mediaCalls;
  }

  /** POST /{ig-user-id}/media_publish only */
  get mediaPublishCallCount(): number {
    return this.mediaPublishCalls;
  }

  resetCallCount(): void {
    this.calls = 0;
    this.mediaCalls = 0;
    this.mediaPublishCalls = 0;
  }

  /**
   * Read-only Graph GET for connectivity preflight.
   * Hard-blocks /media and /media_publish paths (any method).
   */
  async readOnlyGet(
    url: string,
    options: { allowRetry?: boolean; maxRetries?: number; label?: string } = {},
  ): Promise<GraphRequestResult> {
    this.assertReadOnlyAllowed(url);
    return this.request(url, { method: 'GET' }, {
      allowRetry: options.allowRetry !== false,
      maxRetries: options.maxRetries ?? 1,
      label: options.label ?? 'read_only_get',
      readOnly: true,
    });
  }

  /**
   * @param allowRetry — transient 429/5xx only; never for media_publish by default
   */
  async request(
    url: string,
    init: RequestInit,
    options: {
      allowRetry?: boolean;
      maxRetries?: number;
      label?: string;
      readOnly?: boolean;
    } = {},
  ): Promise<GraphRequestResult> {
    if (options.readOnly) {
      this.assertReadOnlyAllowed(url);
      const method = (init.method ?? 'GET').toUpperCase();
      if (method !== 'GET') {
        throw new InstagramGraphApiError(
          'Read-only Graph client forbids non-GET',
          0,
        );
      }
    }

    const allowRetry = options.allowRetry === true;
    const maxRetries = allowRetry ? (options.maxRetries ?? 1) : 0;
    let attempt = 0;
    let lastError: unknown;

    while (attempt <= maxRetries) {
      attempt += 1;
      this.calls += 1;
      this.classifyPublishEndpoint(url, init.method ?? 'GET');
      try {
        const res = await this.fetchImpl(url, init);
        const text = await res.text();
        let json: Record<string, unknown> = {};
        try {
          json = text ? (JSON.parse(text) as Record<string, unknown>) : {};
        } catch {
          json = { raw: text.slice(0, 200) };
        }

        if (res.ok) {
          return { status: res.status, json };
        }

        const errObj = (json.error as Record<string, unknown>) || {};
        const code = typeof errObj.code === 'number' ? errObj.code : undefined;
        const msg =
          typeof errObj.message === 'string'
            ? errObj.message
            : `Graph API HTTP ${res.status}`;
        // Never include Authorization / access_token in thrown message
        const safeMsg = this.redact(msg);
        const retryable =
          res.status === 429 || (res.status >= 500 && res.status <= 599);
        const error = new InstagramGraphApiError(
          safeMsg,
          res.status,
          code,
          retryable,
        );

        if (retryable && attempt <= maxRetries) {
          this.logger.warn(
            `Transient Graph error on ${options.label ?? 'request'} (attempt ${attempt}): HTTP ${res.status}`,
          );
          lastError = error;
          await this.delay(300 * attempt);
          continue;
        }
        throw error;
      } catch (err) {
        if (err instanceof InstagramGraphApiError) throw err;
        const retryable = true; // network
        if (allowRetry && attempt <= maxRetries) {
          this.logger.warn(
            `Network error on ${options.label ?? 'request'} (attempt ${attempt})`,
          );
          lastError = err;
          await this.delay(300 * attempt);
          continue;
        }
        throw new InstagramGraphApiError(
          err instanceof Error ? this.redact(err.message) : 'Network error',
          0,
          undefined,
          retryable,
        );
      }
    }
    throw lastError instanceof Error
      ? lastError
      : new InstagramGraphApiError('Graph request failed', 0);
  }

  assertReadOnlyAllowed(url: string): void {
    let pathname: string;
    try {
      pathname = new URL(url).pathname;
    } catch {
      throw new InstagramGraphApiError('Invalid Graph URL', 0);
    }
    if (/\/media_publish\/?$/i.test(pathname) || /\/media\/?$/i.test(pathname)) {
      throw new InstagramGraphApiError(
        'Connectivity preflight forbids Graph media / media_publish endpoints',
        0,
      );
    }
  }

  private classifyPublishEndpoint(url: string, method: string): void {
    let pathname: string;
    try {
      pathname = new URL(url).pathname;
    } catch {
      return;
    }
    const m = method.toUpperCase();
    if (m !== 'POST') return;
    if (/\/media_publish\/?$/i.test(pathname)) {
      this.mediaPublishCalls += 1;
    } else if (/\/media\/?$/i.test(pathname)) {
      this.mediaCalls += 1;
    }
  }

  private redact(message: string): string {
    return message
      .replace(/access_token=[^&\s]+/gi, 'access_token=[REDACTED]')
      .replace(/Bearer\s+\S+/gi, 'Bearer [REDACTED]')
      .replace(/enc:v1:[^\s]+/gi, 'enc:v1:[REDACTED]');
  }

  private delay(ms: number) {
    return new Promise((r) => setTimeout(r, ms));
  }
}
