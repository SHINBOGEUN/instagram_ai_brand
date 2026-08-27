import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ImageGenerationRequest,
  ImageGenerationResult,
  ImageProvider,
} from './image-provider.interface';

/**
 * Gemini / Imagen image provider (MVP default).
 * Real generation starts in Phase 5.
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
      this.logger.warn(
        'GOOGLE_AI_API_KEY is not set. Returning Phase-1 stub response.',
      );
    } else {
      this.logger.log(
        `Gemini image provider ready (model=${model}). Real generation starts in Phase 5.`,
      );
    }

    return {
      provider: this.name,
      model,
      mimeType: 'image/png',
      raw: {
        stub: true,
        prompt: request.prompt,
        message:
          'Gemini image provider scaffold — generation not enabled in Phase 1.',
      },
    };
  }
}
