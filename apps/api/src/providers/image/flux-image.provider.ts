import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ImageGenerationRequest,
  ImageGenerationResult,
  ImageProvider,
} from './image-provider.interface';

type FluxSubmitResponse = {
  id?: string;
  polling_url?: string;
  detail?: string | { msg?: string }[];
  message?: string;
};

type FluxPollResponse = {
  id?: string;
  status?: string;
  result?: { sample?: string };
  detail?: string | { msg?: string }[];
  message?: string;
};

const DEFAULT_FLUX_MODEL = 'flux-2-pro';
const DEFAULT_API_BASE = 'https://api.bfl.ai';
const DEFAULT_FLUX_MAX_RETRIES = 1;

function isRetryableHttpStatus(status: number): boolean {
  return status === 429 || status >= 500;
}

function isAuthError(status: number, message: string): boolean {
  if (status === 401 || status === 403) return true;
  return /api key|unauthorized|permission|invalid key|authentication|x-key/i.test(
    message,
  );
}

function isRetryableError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const name = (error as { name?: string }).name ?? '';
  const code = (error as { code?: string }).code ?? '';
  if (name === 'TimeoutError' || name === 'AbortError') return true;
  if (code === 'ETIMEDOUT' || code === 'ECONNRESET' || code === 'ENOTFOUND') {
    return true;
  }
  const message = (error as { message?: string }).message ?? '';
  return /network|fetch failed|socket/i.test(message);
}

function extractErrorMessage(payload: FluxSubmitResponse | FluxPollResponse): string {
  if (typeof payload.detail === 'string') return payload.detail;
  if (Array.isArray(payload.detail)) {
    return payload.detail.map((d) => d.msg ?? JSON.stringify(d)).join('; ');
  }
  if (payload.message) return payload.message;
  return 'FLUX API request failed';
}

/**
 * FLUX.2 image generation via Black Forest Labs API (async submit + poll).
 * Official docs: https://docs.bfl.ai/flux_2/flux2_text_to_image
 * Auth: x-key header. Result: signed URL in result.sample (download within 10 min).
 */
@Injectable()
export class FluxImageProvider implements ImageProvider {
  readonly name = 'flux';
  private readonly logger = new Logger(FluxImageProvider.name);

  constructor(private readonly config: ConfigService) {}

  async generate(
    request: ImageGenerationRequest,
  ): Promise<ImageGenerationResult> {
    const apiKey = this.config.get<string>('image.fluxApiKey');
    if (!apiKey) {
      throw new Error(
        'FLUX_API_KEY is not set. Cannot generate images with FLUX.',
      );
    }

    const model =
      request.model && request.model.startsWith('flux')
        ? request.model
        : this.config.get<string>('image.fluxImageModel', DEFAULT_FLUX_MODEL);

    const width =
      request.width ??
      this.config.get<number>('image.fluxImageWidth') ??
      this.config.get<number>('image.outputWidth', 1080);
    const height =
      request.height ??
      this.config.get<number>('image.fluxImageHeight') ??
      this.config.get<number>('image.outputHeight', 1080);

    // BFL diffusion endpoints commonly expect dimensions aligned to 32px.
    const apiWidth = this.alignDimension(width);
    const apiHeight = this.alignDimension(height);

    const timeoutMs = this.config.get<number>('image.requestTimeoutMs', 120000);
    const maxRetries = this.config.get<number>(
      'image.fluxMaxRetries',
      DEFAULT_FLUX_MAX_RETRIES,
    );
    const started = Date.now();
    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        return await this.generateOnce({
          apiKey,
          model,
          prompt: request.prompt,
          width: apiWidth,
          height: apiHeight,
          timeoutMs,
          started,
        });
      } catch (error) {
        lastError =
          error instanceof Error ? error : new Error(String(error));
        const retryable =
          (lastError as { retryable?: boolean }).retryable === true;
        if (!retryable || attempt >= maxRetries) {
          throw lastError;
        }
        this.logger.warn(
          `FLUX image transient failure (attempt ${attempt + 1}/${maxRetries + 1}): ${lastError.message}`,
        );
        await this.delay(1000);
      }
    }

    throw lastError ?? new Error('FLUX image generation failed');
  }

  private async generateOnce(input: {
    apiKey: string;
    model: string;
    prompt: string;
    width: number;
    height: number;
    timeoutMs: number;
    started: number;
  }): Promise<ImageGenerationResult> {
    const baseUrl =
      this.config.get<string>('image.fluxApiBaseUrl') ?? DEFAULT_API_BASE;
    const submitUrl = `${baseUrl.replace(/\/$/, '')}/v1/${input.model}`;

    let submitResponse: Response;
    try {
      submitResponse = await fetch(submitUrl, {
        method: 'POST',
        headers: {
          accept: 'application/json',
          'Content-Type': 'application/json',
          'x-key': input.apiKey,
        },
        body: JSON.stringify({
          prompt: input.prompt,
          width: input.width,
          height: input.height,
        }),
        signal: AbortSignal.timeout(input.timeoutMs),
      });
    } catch (error) {
      const err = new Error(
        `FLUX submit failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      if (isRetryableError(error)) {
        (err as { retryable?: boolean }).retryable = true;
      }
      throw err;
    }

    const submitPayload = (await submitResponse.json()) as FluxSubmitResponse;
    if (!submitResponse.ok) {
      const msg =
        extractErrorMessage(submitPayload) ||
        `FLUX submit failed: HTTP ${submitResponse.status}`;
      const err = new Error(msg);
      if (
        !isAuthError(submitResponse.status, msg) &&
        isRetryableHttpStatus(submitResponse.status)
      ) {
        (err as { retryable?: boolean }).retryable = true;
      }
      // 402 = out of credits — do not retry
      throw err;
    }

    if (!submitPayload.id || !submitPayload.polling_url) {
      throw new Error(
        'FLUX submit response missing id or polling_url',
      );
    }

    const sampleUrl = await this.pollUntilReady(
      submitPayload.polling_url,
      input.apiKey,
      input.timeoutMs,
    );

    const imageBase64 = await this.downloadAsBase64(
      sampleUrl,
      input.apiKey,
      input.timeoutMs,
    );

    this.logger.log(
      `FLUX image generated model=${input.model} in ${Date.now() - input.started}ms`,
    );

    return {
      provider: this.name,
      model: input.model,
      imageBase64,
      imageUrl: sampleUrl,
      mimeType: 'image/jpeg',
      raw: {
        id: submitPayload.id,
        polling_url: submitPayload.polling_url,
        sampleUrl,
      },
    };
  }

  private async pollUntilReady(
    pollingUrl: string,
    apiKey: string,
    timeoutMs: number,
  ): Promise<string> {
    const deadline = Date.now() + timeoutMs;
    let lastStatus = 'Pending';

    while (Date.now() < deadline) {
      let response: Response;
      try {
        response = await fetch(pollingUrl, {
          method: 'GET',
          headers: {
            accept: 'application/json',
            'x-key': apiKey,
          },
          signal: AbortSignal.timeout(
            Math.min(30_000, Math.max(1000, deadline - Date.now())),
          ),
        });
      } catch (error) {
        const err = new Error(
          `FLUX poll failed: ${error instanceof Error ? error.message : String(error)}`,
        );
        if (isRetryableError(error)) {
          (err as { retryable?: boolean }).retryable = true;
        }
        throw err;
      }

      const payload = (await response.json()) as FluxPollResponse;
      if (!response.ok) {
        const msg =
          extractErrorMessage(payload) ||
          `FLUX poll failed: HTTP ${response.status}`;
        const err = new Error(msg);
        if (
          !isAuthError(response.status, msg) &&
          isRetryableHttpStatus(response.status)
        ) {
          (err as { retryable?: boolean }).retryable = true;
        }
        throw err;
      }

      lastStatus = payload.status ?? lastStatus;
      if (payload.status === 'Ready') {
        const sample = payload.result?.sample;
        if (!sample) {
          throw new Error('FLUX Ready response missing result.sample URL');
        }
        return sample;
      }
      if (payload.status === 'Error' || payload.status === 'Failed') {
        throw new Error(
          extractErrorMessage(payload) || `FLUX generation ${payload.status}`,
        );
      }

      await this.delay(500);
    }

    const err = new Error(
      `FLUX poll timed out after ${timeoutMs}ms (last status: ${lastStatus})`,
    );
    (err as { retryable?: boolean }).retryable = true;
    throw err;
  }

  private async downloadAsBase64(
    url: string,
    apiKey: string,
    timeoutMs: number,
  ): Promise<string> {
    let response: Response;
    try {
      response = await fetch(url, {
        method: 'GET',
        headers: {
          // Delivery URLs are signed; x-key is harmless if ignored.
          'x-key': apiKey,
        },
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      const err = new Error(
        `FLUX image download failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      if (isRetryableError(error)) {
        (err as { retryable?: boolean }).retryable = true;
      }
      throw err;
    }

    if (!response.ok) {
      const err = new Error(
        `FLUX image download failed: HTTP ${response.status}`,
      );
      if (isRetryableHttpStatus(response.status)) {
        (err as { retryable?: boolean }).retryable = true;
      }
      throw err;
    }

    const buffer = Buffer.from(await response.arrayBuffer());
    if (!buffer.length) {
      throw new Error('FLUX downloaded image was empty');
    }
    return buffer.toString('base64');
  }

  /** Align to multiples of 32 (common BFL/diffusion requirement). */
  private alignDimension(value: number): number {
    const aligned = Math.max(32, Math.round(value / 32) * 32);
    return aligned;
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
