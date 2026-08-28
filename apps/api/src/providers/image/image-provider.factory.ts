import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FluxImageProvider } from './flux-image.provider';
import { GeminiImageProvider } from './gemini-image.provider';
import { ImageProvider } from './image-provider.interface';
import { MockImageProvider } from './mock-image.provider';
import { OpenAiImageProvider } from './openai-image.provider';

@Injectable()
export class ImageProviderFactory {
  constructor(
    private readonly config: ConfigService,
    private readonly gemini: GeminiImageProvider,
    private readonly openai: OpenAiImageProvider,
    private readonly flux: FluxImageProvider,
    private readonly mock: MockImageProvider,
  ) {}

  getProvider(override?: string): ImageProvider {
    const name = (
      override ?? this.config.get<string>('image.provider', 'gemini')
    )
      .toLowerCase()
      .trim();

    switch (name) {
      case 'gemini':
      case 'google':
        return this.gemini;
      case 'openai':
        return this.openai;
      case 'flux':
        return this.flux;
      case 'mock':
        return this.mock;
      default:
        throw new Error(`Unsupported IMAGE_PROVIDER: ${name}`);
    }
  }
}
