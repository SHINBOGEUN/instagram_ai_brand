import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ImageGenerationRequest,
  ImageGenerationResult,
  ImageProvider,
} from './image-provider.interface';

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
      this.config.get<string>('image.model', 'gemini-2.0-flash-preview-image-generation');
    const apiKey = this.config.get<string>('image.googleApiKey');

    if (!apiKey) {
      throw new Error(
        'GOOGLE_AI_API_KEY is required for Gemini image generation. Set IMAGE_PROVIDER=mock for tests.',
      );
    }

    const started = Date.now();
    const prompt = request.avoidEmbeddedText
      ? `${request.prompt}\n\nDo not include any text, letters, numbers, or watermarks in the image.`
      : request.prompt;

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          responseModalities: ['TEXT', 'IMAGE'],
        },
      }),
    });

    if (!response.ok) {
      const body = await response.text();
      throw new Error(
        `Gemini image API failed (${response.status}): ${body.slice(0, 500)}`,
      );
    }

    const payload = (await response.json()) as {
      candidates?: Array<{
        content?: {
          parts?: Array<{
            inlineData?: { mimeType?: string; data?: string };
            text?: string;
          }>;
        };
      }>;
    };

    const parts = payload.candidates?.[0]?.content?.parts ?? [];
    const imagePart = parts.find((part) => part.inlineData?.data);
    if (!imagePart?.inlineData?.data) {
      throw new Error('Gemini image API returned no image data');
    }

    this.logger.log(
      `Gemini image generated (model=${model}, ${Date.now() - started}ms)`,
    );

    return {
      provider: this.name,
      model,
      imageBase64: imagePart.inlineData.data,
      mimeType: imagePart.inlineData.mimeType ?? 'image/png',
      raw: payload,
    };
  }
}
