import { Module } from '@nestjs/common';
import { AiUsageService } from './usage/ai-usage.service';
import { ClaudeProvider } from './llm/claude.provider';
import { GeminiProvider } from './llm/gemini.provider';
import { LlmProviderFactory } from './llm/llm-provider.factory';
import { OpenAiProvider } from './llm/openai.provider';
import { FluxImageProvider } from '../providers/image/flux-image.provider';
import { GeminiImageProvider } from '../providers/image/gemini-image.provider';
import { ImageProviderFactory } from '../providers/image/image-provider.factory';
import { OpenAiImageProvider } from '../providers/image/openai-image.provider';
import { MockImageProvider } from '../providers/image/mock-image.provider';
import { ProvidersController } from './providers.controller';

@Module({
  controllers: [ProvidersController],
  providers: [
    OpenAiProvider,
    GeminiProvider,
    ClaudeProvider,
    LlmProviderFactory,
    GeminiImageProvider,
    OpenAiImageProvider,
    FluxImageProvider,
    MockImageProvider,
    ImageProviderFactory,
    AiUsageService,
  ],
  exports: [LlmProviderFactory, ImageProviderFactory, AiUsageService],
})
export class AiModule {}
