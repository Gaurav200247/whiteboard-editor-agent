import { EDITOR_NAME, elideContext, stepMessages } from './context';
import type {
  AgentConfig,
  ChatMessage,
  RunRequest,
  StepRecord,
} from './types/agent.types';

const config = (name: string): AgentConfig => ({
  name,
  systemPrompt: `You are the ${name}.`,
  tools: [],
  maxIterations: 8,
});

const request = (over: Partial<RunRequest> = {}): RunRequest => ({
  sessionId: 's',
  prompt: 'delete the auth boxes',
  ...over,
});

const analystStep = (over: Partial<StepRecord> = {}): StepRecord => ({
  agent: 'analyst',
  answer: 'Two boxes match.',
  elementsChanged: 0,
  declined: 0,
  writesFailed: 0,
  foundElements: [],
  ...over,
});

const lastUser = (messages: ChatMessage[]) => messages.at(-1)?.content ?? '';

describe('stepMessages', () => {
  it('starts with the agent prompt and ends with the question', () => {
    const msgs = stepMessages(config('analyst'), request(), []);
    expect(msgs[0]).toEqual({
      role: 'system',
      content: 'You are the analyst.',
    });
    expect(lastUser(msgs)).toBe('delete the auth boxes');
  });

  it('lists the attached elements with their labels', () => {
    const msgs = stepMessages(
      config('analyst'),
      request({ selections: [{ id: 'el_1', label: 'Auth' }, { id: 'el_2' }] }),
      [],
    );
    expect(lastUser(msgs)).toContain(
      '(Elements I selected for context: el_1 "Auth", el_2)',
    );
  });

  it('keeps the last 10 chat turns and cuts long answers to 2000 characters', () => {
    const history = Array.from({ length: 12 }, (_, i) => ({
      prompt: `q${i}`,
      answer: i === 11 ? 'x'.repeat(3000) : `a${i}`,
    }));
    const msgs = stepMessages(config('analyst'), request({ history }), []);
    const users = msgs.filter((m) => m.role === 'user');
    expect(users).toHaveLength(11);
    expect(users[0].content).toBe('q2');
    expect(
      msgs.find((m) => m.content?.startsWith('xxx'))?.content,
    ).toHaveLength(2000);
  });

  it('tells the editor what the analyst found, and warns when only some matches were shown', () => {
    const found = analystStep({
      foundElements: [
        {
          where: { text: ['auth'] },
          ids: ['el_1', 'el_2'],
          labels: ['Auth Service', 'Auth DB'],
          total: 12,
        },
      ],
    });
    const msgs = stepMessages(config(EDITOR_NAME), request(), [found]);
    const text = lastUser(msgs);
    expect(text).toContain('Done so far in this request:');
    expect(text).toContain('- analyst: Two boxes match.');
    expect(text).toContain('Elements found on the board:');
    expect(text).toContain('el_1 "Auth Service"');
    expect(text).toContain('more match than shown');
    expect(text).toContain('Make the change based on that.');
  });

  it('does not hand the analyst found elements, only earlier reports', () => {
    const found = analystStep({
      foundElements: [{ where: {}, ids: ['el_1'], labels: ['A'], total: 1 }],
    });
    const text = lastUser(stepMessages(config('analyst'), request(), [found]));
    expect(text).not.toContain('Elements found on the board');
    expect(text).toContain('Continue from there.');
  });

  it('hands over only the last 5 lookups', () => {
    const lookups = Array.from({ length: 7 }, (_, i) => ({
      where: { text: `t${i}` },
      ids: [`el_${i}`],
      labels: [`L${i}`],
      total: 1,
    }));
    const text = lastUser(
      stepMessages(config(EDITOR_NAME), request(), [
        analystStep({ foundElements: lookups }),
      ]),
    );
    expect(text).not.toContain('el_1 ');
    expect(text).toContain('el_6');
  });
});

describe('elideContext', () => {
  const tool = (n: number, size: number): ChatMessage => ({
    role: 'tool',
    tool_call_id: `t${n}`,
    content: `result-${n}-${'x'.repeat(size)}`,
  });

  it('keeps the last 6 tool results whole and elides older ones past the budget', () => {
    const messages: ChatMessage[] = [
      { role: 'system', content: 'sys' },
      ...Array.from({ length: 8 }, (_, i) => tool(i, 20_000)),
    ];
    const out = elideContext(messages);
    const tools = out.filter((m) => m.role === 'tool');
    expect(tools[0].content?.startsWith('[elided to save context:')).toBe(true);
    expect(tools[1].content?.startsWith('[elided to save context:')).toBe(true);
    expect(tools[2].content).toBe(messages[3].content);
    expect(tools[7].content).toBe(messages[8].content);
  });

  it('leaves everything alone under the budget', () => {
    const messages: ChatMessage[] = [
      { role: 'system', content: 's' },
      tool(0, 100),
      tool(1, 100),
    ];
    expect(elideContext(messages)).toEqual(messages);
  });

  it('does not mutate its input', () => {
    const messages: ChatMessage[] = Array.from({ length: 8 }, (_, i) =>
      tool(i, 20_000),
    );
    const before = messages[0].content;
    elideContext(messages);
    expect(messages[0].content).toBe(before);
  });
});
