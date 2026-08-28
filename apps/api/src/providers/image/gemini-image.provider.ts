import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ImageGenerationRequest,
  ImageGenerationResult,
  ImageProvider,
} from './image-provider.interface';

type GeminiPart = {
  inlineData?: { mimeType?: string; data?: string };
  text?: string;
};

type GeminiResponse = {
  candidates?: Array<{
    content?: { parts?: GeminiPart[] };
  }>;
  usageMetadata?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
    totalTokenCount?: number;
  };
  error?: { message?: string; code?: number };
};

const GEMINI_MAX_RETRIES = 1;

function isRetryableHttpStatus(status: number): boolean {
  return status === 429 || status >= 500;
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

function isAuthError(status: number, message: string): boolean {
  if (status === 401 || status === 403) return true;
  return /api key|unauthorized|permission|invalid key|authentication/i.test(
    message,
  );
}

/**
 * Gemini image generation via Generative Language API (generateContent).
 * Model ID from env IMAGE_MODEL — default gemini-3.1-flash-image (GA).
 */
@Injectable()
export class GeminiImageProvider implements ImageProvider {
  readonly name = 'gemini';
  private readonly logger = new Logger(GeminiImageProvider.name);

  constructor(private readonly config: ConfigService) {}

  async generate(
    request: ImageGenerationRequest,
  ): Promise<ImageGenerationResult> {
    const model =
      request.model ??
      this.config.get<string>('image.model', 'gemini-3.1-flash-image');
    const apiKey = this.config.get<string>('image.googleApiKey');
    if (!apiKey) {
      throw new Error(
        'GOOGLE_AI_API_KEY is not set. Cannot generate images with Gemini.',
      );
    }

    const width =
      request.width ?? this.config.get<number>('image.outputWidth', 1080);
    const height =
      request.height ?? this.config.get<number>('image.outputHeight', 1080);
    const aspectRatio =
      request.aspectRatio ?? this.deriveAspectRatio(width, height);

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
    const body = {
      contents: [{ parts: [{ text: request.prompt }] }],
      generationConfig: {
        responseModalities: ['TEXT', 'IMAGE'],
        imageConfig: {
          aspectRatio,
          imageSize: '1K',
        },
      },
    };

    const timeoutMs = this.config.get<number>('image.requestTimeoutMs', 120000);
    const started = Date.now();
    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= GEMINI_MAX_RETRIES; attempt++) {
      try {
        const result = await this.callGenerateContent(
          url,
          apiKey,
          body,
          timeoutMs,
          model,
          started,
        );
        return result;
      } catch (error) {
        lastError =
          error instanceof Error ? error : new Error(String(error));
        const retryable =
          (lastError as { retryable?: boolean }).retryable === true;
        if (!retryable || attempt >= GEMINI_MAX_RETRIES) {
          throw lastError;
        }
        this.logger.warn(
          `Gemini image transient failure (attempt ${attempt + 1}/${GEMINI_MAX_RETRIES + 1}): ${lastError.message}`,
        );
        await this.delay(1000);
      }
    }

    throw lastError ?? new Error('Gemini image generation failed');
  }

  private async callGenerateContent(
    url: string,
    apiKey: string,
    body: Record<string, unknown>,
    timeoutMs: number,
    model: string,
    started: number,
  ): Promise<ImageGenerationResult> {
    let response: Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      const err = new Error(
        `Gemini image API request failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      if (isRetryableError(error)) {
        (err as { retryable?: boolean }).retryable = true;
      }
      throw err;
    }

    const payload = (await response.json()) as GeminiResponse;
    if (!response.ok) {
      const msg =
        payload.error?.message ??
        `Gemini image API failed: HTTP ${response.status}`;
      const err = new Error(msg);
      if (
        !isAuthError(response.status, msg) &&
        isRetryableHttpStatus(response.status)
      ) {
        (err as { retryable?: boolean }).retryable = true;
      }
      throw err;
    }

    const parts = payload.candidates?.[0]?.content?.parts ?? [];
    const imagePart = parts.find((p) => p.inlineData?.data);
    if (!imagePart?.inlineData?.data) {
      throw new Error('Gemini response did not include image data');
    }

    const outputTokens =
      payload.usageMetadata?.candidatesTokenCount ??
      payload.usageMetadata?.totalTokenCount;

    this.logger.log(
      `Gemini image generated model=${model} in ${Date.now() - started}ms`,
    );

    return {
      provider: this.name,
      model,
      imageBase64: imagePart.inlineData.data,
      mimeType: imagePart.inlineData.mimeType ?? 'image/png',
      outputTokens,
      raw: payload,
    };
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  private deriveAspectRatio(width: number, height: number): string {
    if (width === height) return '1:1';
    if (width > height) return '16:9';
    return '9:16';
  }
}
