import { Injectable } from '@nestjs/common';
import {
  LlmCompletionRequest,
  LlmCompletionResult,
  LlmProvider,
} from './llm-provider.interface';

/** Placeholder for future Claude / Anthropic support. */
@Injectable()
export class ClaudeProvider implements LlmProvider {
  readonly name = 'anthropic';

  async complete(_request: LlmCompletionRequest): Promise<LlmCompletionResult> {
    throw new Error(
      'Claude provider is not implemented yet. Set LLM_PROVIDER=openai for MVP.',
    );
  }
}
