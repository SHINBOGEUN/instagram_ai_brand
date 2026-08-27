import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ClaudeProvider } from './claude.provider';
import { GeminiProvider } from './gemini.provider';
import { LlmProvider } from './llm-provider.interface';
import { OpenAiProvider } from './openai.provider';

@Injectable()
export class LlmProviderFactory {
  constructor(
    private readonly config: ConfigService,
    private readonly openai: OpenAiProvider,
    private readonly gemini: GeminiProvider,
    private readonly claude: ClaudeProvider,
  ) {}

  getProvider(override?: string): LlmProvider {
    const name = (override ?? this.config.get<string>('llm.provider', 'openai'))
      .toLowerCase()
      .trim();

    switch (name) {
      case 'openai':
        return this.openai;
      case 'gemini':
      case 'google':
        return this.gemini;
      case 'anthropic':
      case 'claude':
        return this.claude;
      default:
        throw new Error(`Unsupported LLM_PROVIDER: ${name}`);
    }
  }
}
