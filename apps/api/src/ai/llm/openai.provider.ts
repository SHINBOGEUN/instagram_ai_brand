import {
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  LlmCompletionRequest,
  LlmCompletionResult,
  LlmProvider,
} from './llm-provider.interface';

@Injectable()
export class OpenAiProvider implements LlmProvider {
  readonly name = 'openai';
  private readonly logger = new Logger(OpenAiProvider.name);

  constructor(private readonly config: ConfigService) {}

  async complete(request: LlmCompletionRequest): Promise<LlmCompletionResult> {
    const model =
      request.model ?? this.config.get<string>('llm.model') ?? 'gpt-4o-mini';
    const apiKey = this.config.get<string>('llm.openaiApiKey');

    if (!apiKey) {
      throw new UnauthorizedException(
        'OPENAI_API_KEY is not configured. Set it in the environment.',
      );
    }

    const body: Record<string, unknown> = {
      model,
      messages: request.messages,
      temperature: request.temperature ?? 0.2,
      max_tokens: request.maxTokens ?? 2500,
    };

    if (request.jsonSchema) {
      body.response_format = {
        type: 'json_schema',
        json_schema: {
          name: request.jsonSchema.name,
          strict: request.jsonSchema.strict ?? true,
          schema: request.jsonSchema.schema,
        },
      };
    } else if (request.json) {
      body.response_format = { type: 'json_object' };
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 60_000);

    try {
      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      if (response.status === 401) {
        throw new UnauthorizedException('OpenAI API key is invalid');
      }

      if (response.status === 429) {
        throw new ServiceUnavailableException('OpenAI rate limit exceeded');
      }

      if (!response.ok) {
        this.logger.error(
          `OpenAI request failed status=${response.status} model=${model}`,
        );
        throw new ServiceUnavailableException(
          `OpenAI API error (status ${response.status})`,
        );
      }

      const payload = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
        usage?: {
          prompt_tokens?: number;
          completion_tokens?: number;
          total_tokens?: number;
        };
      };

      const content = payload.choices?.[0]?.message?.content;
      if (!content) {
        throw new ServiceUnavailableException('OpenAI returned empty content');
      }

      const inputTokens = payload.usage?.prompt_tokens;
      const outputTokens = payload.usage?.completion_tokens;
      const totalTokens =
        payload.usage?.total_tokens ??
        (inputTokens ?? 0) + (outputTokens ?? 0);

      this.logger.log(
        `OpenAI complete model=${model} in=${inputTokens ?? '-'} out=${outputTokens ?? '-'}`,
      );

      return {
        provider: this.name,
        model,
        content,
        inputTokens,
        outputTokens,
        totalTokens,
        raw: { usage: payload.usage },
      };
    } catch (error) {
      if (
        error instanceof UnauthorizedException ||
        error instanceof ServiceUnavailableException
      ) {
        throw error;
      }
      if ((error as Error).name === 'AbortError') {
        throw new ServiceUnavailableException('OpenAI request timed out');
      }
      this.logger.error(`OpenAI request failed: ${(error as Error).message}`);
      throw new ServiceUnavailableException('OpenAI request failed');
    } finally {
      clearTimeout(timeout);
    }
  }
}
