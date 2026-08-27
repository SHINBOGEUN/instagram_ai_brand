import { Injectable } from '@nestjs/common';
import {
  LlmCompletionRequest,
  LlmCompletionResult,
  LlmProvider,
} from './llm-provider.interface';

/** Placeholder for future Gemini LLM support. */
@Injectable()
export class GeminiProvider implements LlmProvider {
  readonly name = 'gemini';

  async complete(_request: LlmCompletionRequest): Promise<LlmCompletionResult> {
    throw new Error(
      'Gemini LLM provider is not implemented yet. Set LLM_PROVIDER=openai for MVP.',
    );
  }
}
