import { Injectable } from '@nestjs/common';
import {
  ImageGenerationRequest,
  ImageGenerationResult,
  ImageProvider,
} from './image-provider.interface';

/** Placeholder for future OpenAI Image support. */
@Injectable()
export class OpenAiImageProvider implements ImageProvider {
  readonly name = 'openai';

  async generate(
    _request: ImageGenerationRequest,
  ): Promise<ImageGenerationResult> {
    throw new Error(
      'OpenAI image provider is not implemented yet. Set IMAGE_PROVIDER=gemini for MVP.',
    );
  }
}
