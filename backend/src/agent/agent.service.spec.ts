import { AgentService } from './agent.service';
import { LlmError } from './types/agent.errors';
import type {
  ChatMessage,
  ConfirmationAnswer,
  LlmResponse,
  NextStep,
} from './types/agent.types';

const SESSION = 's1';
const A = 'el_aaaaaaaa';
const B = 'el_bbbbbbbb';

const say = (content: string): LlmResponse => ({
  content,
  toolCalls: [],
  totalTokens: 5,
});
const call = (name: string, args: unknown, id = `c-${name}`): LlmResponse => ({
  content: null,
  totalTokens: 5,
  toolCalls: [
    {
      id,
      type: 'function',
      function: {
        name,
        arguments: typeof args === 'string' ? args : JSON.stringify(args),
      },
    },
  ],
});

interface Options {
  chat: Array<LlmResponse | (() => Promise<LlmResponse>)>;
  decide?: Array<{
    choice: NextStep;
    confidence?: number;
    wants?: number;
  } | null>;
  tools?: Record<string, unknown>;
  confirm?: ConfirmationAnswer;
  /** Whether the image service has a provider ready; default true. */
  imagesReady?: boolean;
}

function harness(opts: Options) {
  const snapshots: ChatMessage[][] = [];
  const chats = [...opts.chat];
  const decisions = [
    ...(opts.decide ?? [{ choice: 'analyse' }, { choice: 'answer' }]),
  ];
  const events: Array<{ event: string; payload: Record<string, unknown> }> = [];

  const llm = {
    chat: jest.fn(async (messages: ChatMessage[]) => {
      snapshots.push(JSON.parse(JSON.stringify(messages)) as ChatMessage[]);
      const next = chats.shift();
      if (!next) return say('done');
      return typeof next === 'function' ? next() : next;
    }),
    decide: jest.fn(() => {
      const d = decisions.shift() ?? { choice: 'answer' as NextStep };
      if (d === null) return Promise.resolve(null);
      return Promise.resolve({
        choice: d.choice,
        confidence: d.confidence ?? 0.9,
        flags: { wants_change: d.wants ?? 0, follow_up: 0 },
      });
    }),
  };
  const socket = {
    isConnected: jest.fn(() => true),
    emit: jest.fn(
      (_s: string, event: string, payload: Record<string, unknown>) => {
        events.push({ event, payload });
      },
    ),
    executeTool: jest.fn(
      (...call: [string, string, Record<string, unknown>?]) => {
        const out = opts.tools?.[call[1]];
        if (typeof out === 'function') {
          return Promise.resolve((out as (a: unknown) => unknown)(call[2]));
        }
        if (out instanceof Error) return Promise.reject(out);
        return Promise.resolve(out ?? {});
      },
    ),
    requestConfirmation: jest.fn(() =>
      Promise.resolve(opts.confirm ?? { accepted: true }),
    ),
  };
  const telemetry = {
    registerTools: jest.fn(),
    recordToolCall: jest.fn(),
    recordRun: jest.fn(),
    boardShape: jest.fn(() => null),
  };
  const service = new AgentService(
    socket as never,
    llm as never,
    telemetry as never,
    { status: () => ({ available: opts.imagesReady ?? true }) } as never,
  );
  const names = () => events.map((e) => e.event);
  const result = () => events.filter((e) => e.event === 'agent.run.result');
  return { service, llm, socket, telemetry, events, names, result, snapshots };
}

const run = (h: ReturnType<typeof harness>, prompt = 'q') =>
  h.service.run({ sessionId: SESSION, prompt });

describe('AgentService pictures', () => {
  const editorTools = async (images: boolean | undefined, ready = true) => {
    const h = harness({
      ...{ decide: [{ choice: 'edit' as NextStep, wants: 0.9 }] },
      chat: [say('ok')],
      imagesReady: ready,
    });
    await h.service.run({ sessionId: SESSION, prompt: 'q', images });
    const call = h.llm.chat.mock.calls.find(
      (c) =>
        (c as unknown[])[1] &&
        ((c as unknown[])[1] as { tools?: unknown[] }).tools,
    ) as unknown as [
      ChatMessage[],
      { tools: Array<{ function: { name: string } }> },
    ];
    return {
      names: call[1].tools.map((t) => t.function.name),
      system: call[0][0].content ?? '',
    };
  };

  it('gives the editor add_image only when the user left pictures on and a provider is ready', async () => {
    expect((await editorTools(true)).names).toContain('add_image');
    expect((await editorTools(false)).names).not.toContain('add_image');
    expect((await editorTools(undefined)).names).not.toContain('add_image');
    expect((await editorTools(true, false)).names).not.toContain('add_image');
  });

  it('tells the editor whether it may add pictures', async () => {
    expect((await editorTools(true)).system).toMatch(/add_image/);
    expect((await editorTools(false)).system).toMatch(/can't add pictures/);
  });
});

describe('AgentService run loop', () => {
  it('emits events in order and ends with exactly one result', async () => {
    const h = harness({
      chat: [call('describe_board', {}), say('It has 3 boxes.')],
      tools: { describe_board: { counts: { rectangle: 3 }, frames: [] } },
    });
    await run(h);
    expect(h.names()).toEqual([
      'agent.run.started',
      'agent.run.route',
      'agent.run.thinking',
      'agent.run.task.started',
      'agent.run.task.completed',
      'agent.run.thinking',
      'agent.run.result',
    ]);
    expect(h.result()).toHaveLength(1);
    expect(h.result()[0].payload).toMatchObject({
      status: 'completed',
      finalAnswer: 'It has 3 boxes.',
    });
  });

  it('refuses an identical repeat call without running it twice', async () => {
    const h = harness({
      chat: [
        {
          content: null,
          totalTokens: 1,
          toolCalls: [
            {
              id: 'a',
              type: 'function',
              function: { name: 'find_text', arguments: '{"text":"x"}' },
            },
            {
              id: 'b',
              type: 'function',
              function: { name: 'find_text', arguments: '{"text":"x"}' },
            },
          ],
        },
        say('ok'),
      ],
      tools: { find_text: { total: 0, elements: [] } },
    });
    await run(h);
    expect(
      h.socket.executeTool.mock.calls.filter((c) => c[1] === 'find_text'),
    ).toHaveLength(1);
    const second = h.snapshots[1].find((m) => m.tool_call_id === 'b');
    expect(second?.content).toContain('already');
    // The earlier result may have been elided from context, so the repeat hands it back instead of leaving the model stuck.
    expect(second?.content).toContain('"total":0');
  });

  it('never sends a tool the agent does not have to the browser', async () => {
    const h = harness({ chat: [call('nope', {}), say('ok')] });
    await run(h);
    expect(h.socket.executeTool.mock.calls.some((c) => c[1] === 'nope')).toBe(
      false,
    );
    expect(h.snapshots[1].find((m) => m.role === 'tool')?.content).toContain(
      'not an available tool',
    );
  });

  it('answers every tool call, even one with invalid JSON arguments', async () => {
    const h = harness({
      chat: [
        {
          content: null,
          totalTokens: 1,
          toolCalls: [
            {
              id: 'a',
              type: 'function',
              function: { name: 'describe_board', arguments: '{}' },
            },
            {
              id: 'b',
              type: 'function',
              function: { name: 'find_text', arguments: '{not json' },
            },
          ],
        },
        say('ok'),
      ],
      tools: { describe_board: { counts: {}, frames: [] } },
    });
    await run(h);
    const next = h.snapshots[1];
    const assistant = next.find((m) => m.tool_calls);
    const answered = next
      .filter((m) => m.role === 'tool')
      .map((m) => m.tool_call_id);
    expect(assistant?.tool_calls?.map((c) => c.id)).toEqual(['a', 'b']);
    expect(answered).toEqual(['a', 'b']);
  });

  it('fails the run with a readable code when the chat model is not configured', async () => {
    const h = harness({
      chat: [
        () => Promise.reject(new LlmError('no key', 'LLM_NOT_CONFIGURED')),
      ],
    });
    await run(h);
    expect(h.result()[0].payload).toMatchObject({
      status: 'failed',
      errorCode: 'LLM_NOT_CONFIGURED',
    });
  });

  it('refuses a second run in the same session', async () => {
    let release: (r: LlmResponse) => void = () => undefined;
    const h = harness({
      chat: [() => new Promise<LlmResponse>((r) => (release = r))],
    });
    const first = run(h);
    await new Promise((r) => setTimeout(r, 20));
    await run(h);
    expect(
      h.result().some((e) => e.payload.errorCode === 'RUN_IN_PROGRESS'),
    ).toBe(true);
    // The rejected run must not announce itself: the browser would mistake it for the live one.
    expect(h.names().filter((n) => n === 'agent.run.started')).toHaveLength(1);
    release(say('done'));
    await first;
  });
});

describe('AgentService writes', () => {
  const editorFlow = { decide: [{ choice: 'edit' as NextStep, wants: 0.9 }] };
  const readBoth = {
    read_elements: {
      elements: [
        { id: A, label: 'Cache', type: 'rectangle' },
        { id: B, label: 'Auth', type: 'rectangle' },
      ],
      missing: [],
    },
  };

  it('stops the run when the user declines a delete, without asking the decision model again', async () => {
    const h = harness({
      ...editorFlow,
      chat: [call('delete_elements', { ids: [A] })],
      tools: readBoth,
      confirm: { accepted: false },
    });
    await run(h);
    const completed = h.events.filter(
      (e) => e.event === 'agent.run.task.completed',
    );
    expect(completed[0].payload).toMatchObject({
      success: false,
      errorCode: 'CONFIRMATION_REJECTED',
    });
    expect(
      h.socket.executeTool.mock.calls.some((c) => c[1] === 'delete_elements'),
    ).toBe(false);
    expect(h.llm.decide).toHaveBeenCalledTimes(1);
    expect(h.result()[0].payload.finalAnswer).toContain("didn't make");
  });

  it('deletes only the elements the user allowed', async () => {
    const h = harness({
      ...editorFlow,
      chat: [call('delete_elements', { ids: [A, B] }), say('Removed Cache.')],
      tools: {
        ...readBoth,
        delete_elements: { changedIds: [A], createdIds: [] },
      },
      confirm: { accepted: true, items: [0] },
    });
    await run(h);
    const del = h.socket.executeTool.mock.calls.find(
      (c) => c[1] === 'delete_elements',
    );
    expect(del?.[2]).toEqual({ ids: [A] });
    expect(h.result()[0].payload).toMatchObject({ status: 'completed' });
    expect(
      (h.result()[0].payload.metrics as { elementsChanged: number })
        .elementsChanged,
    ).toBe(1);
  });

  it('asks nothing before drawing a new diagram', async () => {
    const h = harness({
      ...editorFlow,
      chat: [
        call('create_diagram', { nodes: [{ id: 'a', label: 'A' }], edges: [] }),
        say('Drew it.'),
      ],
      tools: { create_diagram: { createdIds: [A], changedIds: [] } },
    });
    await run(h);
    expect(h.socket.requestConfirmation).not.toHaveBeenCalled();
    expect(
      h.socket.executeTool.mock.calls.some((c) => c[1] === 'create_diagram'),
    ).toBe(true);
  });

  it('checks more than 30 targets in chunks and still asks once for all of them', async () => {
    const ids = Array.from(
      { length: 35 },
      (_, i) => `el_${String(i).padStart(8, '0')}`,
    );
    const reads: string[][] = [];
    const h = harness({
      ...editorFlow,
      chat: [call('delete_elements', { ids }), say('Removed them.')],
      tools: {
        read_elements: (args: { ids: string[] }) => {
          reads.push(args.ids);
          return {
            elements: args.ids.map((id) => ({
              id,
              label: id,
              type: 'rectangle',
            })),
            missing: [],
          };
        },
        delete_elements: { changedIds: ids, createdIds: [] },
      },
    });
    await run(h);
    expect(reads.map((r) => r.length)).toEqual([30, 5]);
    expect(h.socket.requestConfirmation).toHaveBeenCalledTimes(1);
    const asked = h.socket.requestConfirmation.mock.calls[0] as unknown as [
      string,
      { items: unknown[] },
    ];
    expect(asked[1].items).toHaveLength(35);
    const del = h.socket.executeTool.mock.calls.find(
      (c) => c[1] === 'delete_elements',
    );
    expect((del?.[2] as { ids: string[] }).ids).toHaveLength(35);
  });

  it('refuses an invalid write before it reaches the browser', async () => {
    const h = harness({
      ...editorFlow,
      chat: [call('delete_elements', { ids: [] }), say('Could not.')],
    });
    await run(h);
    expect(
      h.socket.executeTool.mock.calls.some((c) => c[1] === 'delete_elements'),
    ).toBe(false);
    expect(h.snapshots[1].find((m) => m.role === 'tool')?.content).toContain(
      'Error',
    );
  });

  it('fails the write when an id is no longer on the board', async () => {
    const h = harness({
      ...editorFlow,
      chat: [
        call('delete_elements', { ids: [A] }),
        say('It was already gone.'),
      ],
      tools: { read_elements: { elements: [], missing: [A] } },
    });
    await run(h);
    expect(h.socket.requestConfirmation).not.toHaveBeenCalled();
    expect(h.snapshots[1].find((m) => m.role === 'tool')?.content).toContain(A);
  });
});
