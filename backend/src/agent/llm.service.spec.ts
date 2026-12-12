import type { AppConfigService } from '../config';
import { LlmService } from './llm.service';

const config = (over: Partial<Record<string, unknown>> = {}) =>
  ({
    inceptionApiKey: 'k',
    inceptionModel: 'mercury-2',
    inceptionMaxTokens: 4096,
    openrouterApiKey: 'o',
    jevModel: 'typesafe/jev-1.14',
    ...over,
  }) as unknown as AppConfigService;

const reply = (body: unknown, ok = true, status = 200) =>
  ({
    ok,
    status,
    json: () => Promise.resolve(body),
    text: () => Promise.resolve(JSON.stringify(body)),
  }) as Response;

describe('LlmService', () => {
  const realFetch = global.fetch;
  afterEach(() => {
    global.fetch = realFetch;
  });

  it('chat refuses to run without an inception key', async () => {
    const llm = new LlmService(config({ inceptionApiKey: undefined }));
    await expect(llm.chat([])).rejects.toMatchObject({
      code: 'LLM_NOT_CONFIGURED',
    });
  });

  it('chat maps tool calls and token usage', async () => {
    global.fetch = jest.fn().mockResolvedValue(
      reply({
        choices: [
          {
            message: {
              content: null,
              tool_calls: [
                {
                  id: 't1',
                  type: 'function',
                  function: { name: 'describe_board', arguments: '{}' },
                },
              ],
            },
          },
        ],
        usage: { total_tokens: 42 },
      }),
    );
    const out = await new LlmService(config()).chat(
      [{ role: 'user', content: 'hi' }],
      { tools: [] },
    );
    expect(out.toolCalls[0].function.name).toBe('describe_board');
    expect(out.totalTokens).toBe(42);
  });

  it('decide returns null when the request fails', async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error('boom'));
    const out = await new LlmService(config()).decide(
      {},
      { instructions: 'x', criteria: { a: 'a', b: 'b' } },
    );
    expect(out).toBeNull();
  });

  it('decide returns null without an openrouter key', async () => {
    const out = await new LlmService(
      config({ openrouterApiKey: undefined }),
    ).decide({}, { instructions: 'x', criteria: { a: 'a' } });
    expect(out).toBeNull();
  });

  it('decide returns the choice, confidence and yes/no flags', async () => {
    global.fetch = jest.fn().mockResolvedValue(
      reply({
        answers: {
          decision: { choice: 'edit', confidence: 0.8 },
          wants_change: { noul: 0.9 },
        },
      }),
    );
    const out = await new LlmService(config()).decide(
      {},
      { instructions: 'x', criteria: { analyse: 'a', edit: 'e', answer: 'n' } },
      { flags: { wants_change: 'does it?' } },
    );
    expect(out).toEqual({
      choice: 'edit',
      confidence: 0.8,
      flags: { wants_change: 0.9 },
    });
  });

  it('decide rethrows when the run was cancelled', async () => {
    const controller = new AbortController();
    controller.abort();
    global.fetch = jest.fn().mockRejectedValue(new Error('aborted'));
    await expect(
      new LlmService(config()).decide(
        {},
        { instructions: 'x', criteria: { a: 'a' } },
        { signal: controller.signal },
      ),
    ).rejects.toThrow('aborted');
  });
});
