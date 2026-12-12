import { Injectable } from '@nestjs/common';
import { AppConfigService } from '../config';
import { toErrorMessage } from '../shared';
import type {
  ChatMessage,
  Decision,
  LlmResponse,
  LlmToolCall,
  ToolDefinition,
} from './types/agent.types';
import { LlmError } from './types/agent.errors';

const COMPLETIONS_URL = 'https://api.inceptionlabs.ai/v1/chat/completions';
// OpenRouter's System One endpoint: same body and answers as TypeSafe's own API, chat clients don't apply.
const DECISION_URL = 'https://openrouter.ai/api/v1/systemone';
const DECISION_KEY = 'decision';

interface CompletionResponse {
  choices?: {
    message?: { content?: string | null; tool_calls?: LlmToolCall[] };
  }[];
  usage?: { total_tokens?: number };
}

interface DecisionResponse {
  answers?: Record<
    string,
    { choice?: string; confidence?: number; noul?: number }
  >;
}

/**
 * The two models the agent uses: Inception's Mercury for chat and tool calls
 * (OpenAI-compatible), and TypeSafe's Jev via OpenRouter for typed decisions,
 * which returns a choice with a confidence instead of generated text.
 */
@Injectable()
export class LlmService {
  constructor(private readonly config: AppConfigService) {}

  async chat(
    messages: ChatMessage[],
    options: { tools?: ToolDefinition[]; signal?: AbortSignal } = {},
  ): Promise<LlmResponse> {
    const apiKey = this.config.inceptionApiKey;
    if (!apiKey) {
      throw new LlmError('INCEPTION_API_KEY is not set', 'LLM_NOT_CONFIGURED');
    }

    const hasTools = !!options.tools?.length;
    const body = {
      model: this.config.inceptionModel,
      max_tokens: this.config.inceptionMaxTokens,
      reasoning_effort: 'low',
      messages,
      ...(hasTools ? { tools: options.tools, tool_choice: 'auto' } : {}),
    };

    let response: Response;
    try {
      response = await fetch(COMPLETIONS_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(body),
        signal: options.signal,
      });
    } catch (err: unknown) {
      if (options.signal?.aborted) throw err;
      throw new LlmError(`Mercury request failed: ${toErrorMessage(err)}`);
    }

    if (!response.ok) {
      const text = await response.text();
      throw new LlmError(
        `Mercury returned ${response.status}: ${text.slice(0, 500)}`,
        'LLM_HTTP_ERROR',
      );
    }

    const data = (await response.json()) as CompletionResponse;
    const message = data.choices?.[0]?.message;
    if (!message) throw new LlmError('Mercury returned no message');

    return {
      content: message.content ?? null,
      toolCalls: message.tool_calls ?? [],
      totalTokens: data.usage?.total_tokens ?? 0,
    };
  }

  /**
   * Asks Jev to pick one of `criteria`'s keys for `state` (each value says when
   * that choice applies). Optional yes/no `flags` are answered in the same call
   * and come back as the probability of "yes". Returns null when Jev isn't
   * configured or can't be reached, so the run can fall back; a cancelled run
   * still throws.
   */
  async decide<T extends string>(
    state: unknown,
    question: { instructions: string; criteria: Record<T, string> },
    options: { signal?: AbortSignal; flags?: Record<string, string> } = {},
  ): Promise<Decision<T> | null> {
    const apiKey = this.config.openrouterApiKey;
    if (!apiKey) return null;

    const body = {
      model: this.config.jevModel,
      state,
      questions: {
        [DECISION_KEY]: {
          type: 'choice',
          instructions: question.instructions,
          criteria: question.criteria,
        },
        ...Object.fromEntries(
          Object.entries(options.flags ?? {}).map(([name, instructions]) => [
            name,
            { type: 'noul', instructions },
          ]),
        ),
      },
    };

    try {
      const response = await fetch(DECISION_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(body),
        signal: options.signal,
      });
      if (!response.ok) return null;

      const data = (await response.json()) as DecisionResponse;
      const answer = data.answers?.[DECISION_KEY];
      const choice = answer?.choice;
      if (!choice || !(choice in question.criteria)) return null;

      const flags = Object.fromEntries(
        Object.keys(options.flags ?? {}).map((name) => [
          name,
          data.answers?.[name]?.noul ?? 0,
        ]),
      );
      return { choice: choice as T, confidence: answer.confidence ?? 0, flags };
    } catch (err: unknown) {
      if (options.signal?.aborted) throw err;
      return null;
    }
  }
}
