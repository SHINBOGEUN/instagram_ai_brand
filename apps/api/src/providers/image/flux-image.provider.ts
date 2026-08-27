import { Injectable } from '@nestjs/common';
import {
  ImageGenerationRequest,
  ImageGenerationResult,
  ImageProvider,
} from './image-provider.interface';

/** Placeholder for future FLUX support. */
@Injectable()
export class FluxImageProvider implements ImageProvider {
  readonly name = 'flux';

  async generate(
    _request: ImageGenerationRequest,
  ): Promise<ImageGenerationResult> {
    throw new Error(
      'FLUX image provider is not implemented yet. Set IMAGE_PROVIDER=gemini for MVP.',
    );
  }
}
