import { Injectable } from '@nestjs/common';
import {
  ImageGenerationRequest,
  ImageGenerationResult,
  ImageProvider,
} from '../../providers/image/image-provider.interface';

/** 1×1 red PNG for tests (minimal valid PNG). */
const FIXTURE_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

@Injectable()
export class MockImageProvider implements ImageProvider {
  readonly name = 'mock';

  async generate(
    request: ImageGenerationRequest,
  ): Promise<ImageGenerationResult> {
    return {
      provider: this.name,
      model: request.model ?? 'mock-image',
      imageBase64: FIXTURE_PNG_BASE64,
      mimeType: 'image/png',
      outputTokens: 1120,
      raw: { stub: true, prompt: request.prompt },
    };
  }
}
