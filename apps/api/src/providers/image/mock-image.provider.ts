import { Injectable } from '@nestjs/common';
import {
  ImageGenerationRequest,
  ImageGenerationResult,
  ImageProvider,
} from './image-provider.interface';

/** 1x1 PNG (transparent) for tests and local dev without API keys. */
const MOCK_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

@Injectable()
export class MockImageProvider implements ImageProvider {
  readonly name = 'mock';

  async generate(
    request: ImageGenerationRequest,
  ): Promise<ImageGenerationResult> {
    return {
      provider: this.name,
      model: 'mock-v1',
      imageBase64: MOCK_PNG_BASE64,
      mimeType: 'image/png',
      raw: { mock: true, prompt: request.prompt },
    };
  }
}
