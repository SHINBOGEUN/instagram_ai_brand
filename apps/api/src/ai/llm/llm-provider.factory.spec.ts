import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { LlmProviderFactory } from './llm-provider.factory';
import { OpenAiProvider } from './openai.provider';
import { GeminiProvider } from './gemini.provider';
import { ClaudeProvider } from './claude.provider';

describe('LlmProviderFactory', () => {
  let factory: LlmProviderFactory;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        LlmProviderFactory,
        OpenAiProvider,
        GeminiProvider,
        ClaudeProvider,
        {
          provide: ConfigService,
          useValue: {
            get: (key: string, defaultValue?: string) => {
              if (key === 'llm.provider') return 'openai';
              if (key === 'llm.model') return 'gpt-4o-mini';
              return defaultValue;
            },
          },
        },
      ],
    }).compile();

    factory = module.get(LlmProviderFactory);
  });

  it('returns openai provider by default', () => {
    expect(factory.getProvider().name).toBe('openai');
  });

  it('can select gemini provider by name', () => {
    expect(factory.getProvider('gemini').name).toBe('gemini');
  });
});
