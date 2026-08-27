import { Controller, Get } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LlmProviderFactory } from './llm/llm-provider.factory';
import { ImageProviderFactory } from '../providers/image/image-provider.factory';

@Controller('providers')
export class ProvidersController {
  constructor(
    private readonly config: ConfigService,
    private readonly llmFactory: LlmProviderFactory,
    private readonly imageFactory: ImageProviderFactory,
  ) {}

  @Get()
  getProviders() {
    const llm = this.llmFactory.getProvider();
    const image = this.imageFactory.getProvider();

    return {
      llm: {
        active: llm.name,
        model: this.config.get<string>('llm.model'),
        available: ['openai', 'gemini', 'anthropic'],
        implemented: ['openai'],
      },
      image: {
        active: image.name,
        model: this.config.get<string>('image.model'),
        available: ['gemini', 'openai', 'flux'],
        implemented: ['gemini'],
      },
    };
  }
}
