import { CONFIRM_TOOLS, WRITE_TOOLS, planWrite } from './tools';

const ok = (r: ReturnType<typeof planWrite>) => {
  if (!r.ok) throw new Error(r.error);
  return r.plan;
};
const refusal = (r: ReturnType<typeof planWrite>): string => {
  if (r.ok) throw new Error('expected a refusal');
  return r.error;
};

describe('create_diagram styling', () => {
  const nodes = [
    { id: 'a', label: 'Start', kind: 'start' },
    { id: 'b', label: 'Check', kind: 'decision', color: 'red' },
    { id: 'c', label: 'Database', kind: 'data', icon: 'database' },
  ];

  it('passes kinds, colours and icons through, and leaves the shape to the kind', () => {
    const plan = ok(planWrite('create_diagram', { nodes, edges: [] }));
    const sent = plan.browserArgs.nodes as Array<Record<string, unknown>>;
    expect(sent[0]).toEqual({ id: 'a', label: 'Start', kind: 'start' });
    expect(sent[1]).toMatchObject({ kind: 'decision', color: 'red' });
    expect(sent[2]).toMatchObject({ icon: 'database' });
    expect(sent[0].shape).toBeUndefined();
  });

  it('refuses an unknown kind, colour or icon and names it', () => {
    expect(
      refusal(
        planWrite('create_diagram', {
          nodes: [{ id: 'a', label: 'A', kind: 'blob' }],
          edges: [],
        }),
      ),
    ).toContain('blob');
    expect(
      refusal(
        planWrite('create_diagram', {
          nodes: [{ id: 'a', label: 'A', color: 'chartreuse' }],
          edges: [],
        }),
      ),
    ).toContain('chartreuse');
    expect(
      refusal(
        planWrite('create_diagram', {
          nodes: [{ id: 'a', label: 'A', icon: 'unicorn' }],
          edges: [],
        }),
      ),
    ).toContain('unicorn');
  });

  it('passes edge line styles and arrowheads through', () => {
    const plan = ok(
      planWrite('create_diagram', {
        nodes: nodes.slice(0, 2),
        edges: [
          {
            from: 'a',
            to: 'b',
            style: 'dashed',
            arrowhead: 'triangle_outline',
            startArrowhead: 'diamond',
          },
        ],
      }),
    );
    expect(
      (plan.browserArgs.edges as Array<Record<string, unknown>>)[0],
    ).toMatchObject({
      style: 'dashed',
      arrowhead: 'triangle_outline',
      startArrowhead: 'diamond',
    });
  });

  it('refuses an unknown line style or arrowhead', () => {
    const two = nodes.slice(0, 2);
    expect(
      refusal(
        planWrite('create_diagram', {
          nodes: two,
          edges: [{ from: 'a', to: 'b', style: 'wavy' }],
        }),
      ),
    ).toContain('wavy');
    expect(
      refusal(
        planWrite('create_diagram', {
          nodes: two,
          edges: [{ from: 'a', to: 'b', arrowhead: 'star' }],
        }),
      ),
    ).toContain('star');
  });
});

describe('create_sequence_diagram', () => {
  const participants = [
    { id: 'u', label: 'User', kind: 'actor' },
    { id: 'api', label: 'API' },
    { id: 'db', label: 'DB', kind: 'data' },
  ];
  const messages = [
    { from: 'u', to: 'api', label: 'login' },
    { from: 'api', to: 'db', label: 'query' },
    { from: 'db', to: 'api', label: 'row', kind: 'reply' },
    { from: 'api', to: 'api', label: 'check', kind: 'self' },
  ];

  it('plans a valid sequence diagram without asking first', () => {
    const plan = ok(
      planWrite('create_sequence_diagram', {
        participants,
        messages,
        title: 'Login',
      }),
    );
    expect(plan.browserTool).toBe('create_sequence_diagram');
    expect(plan.targetIds).toEqual([]);
    expect(plan.description).toBe(
      'Draw a sequence diagram (3 participants, 4 messages)',
    );
    expect(WRITE_TOOLS.has('create_sequence_diagram')).toBe(true);
    expect(CONFIRM_TOOLS.has('create_sequence_diagram')).toBe(false);
  });

  it('refuses too few or too many participants and messages', () => {
    expect(
      refusal(
        planWrite('create_sequence_diagram', {
          participants: participants.slice(0, 1),
          messages,
        }),
      ),
    ).toContain('2');
    const many = Array.from({ length: 11 }, (_, i) => ({
      id: `p${i}`,
      label: `P${i}`,
    }));
    expect(
      refusal(
        planWrite('create_sequence_diagram', {
          participants: many,
          messages: [],
        }),
      ),
    ).toContain('10');
    const lots = Array.from({ length: 41 }, () => ({
      from: 'u',
      to: 'api',
      label: 'x',
    }));
    expect(
      refusal(
        planWrite('create_sequence_diagram', { participants, messages: lots }),
      ),
    ).toContain('40');
    expect(
      refusal(
        planWrite('create_sequence_diagram', { participants, messages: [] }),
      ),
    ).toMatch(/message/);
  });

  it('refuses duplicate participants, unknown senders and receivers, and unknown message kinds', () => {
    expect(
      refusal(
        planWrite('create_sequence_diagram', {
          participants: [...participants, { id: 'u', label: 'Again' }],
          messages,
        }),
      ),
    ).toContain('"u"');
    expect(
      refusal(
        planWrite('create_sequence_diagram', {
          participants,
          messages: [{ from: 'u', to: 'zz', label: 'x' }],
        }),
      ),
    ).toContain('"zz"');
    expect(
      refusal(
        planWrite('create_sequence_diagram', {
          participants,
          messages: [{ from: 'u', to: 'api', kind: 'weird' }],
        }),
      ),
    ).toContain('weird');
  });
});

describe('update_elements restyling', () => {
  it('accepts a line style or a look as the only change', () => {
    const dashed = ok(
      planWrite('update_elements', {
        updates: [{ id: 'el_aaaaaaaa', strokeStyle: 'dashed' }],
      }),
    );
    expect(
      (dashed.browserArgs.updates as Array<Record<string, unknown>>)[0]
        .strokeStyle,
    ).toBe('dashed');
    const clean = ok(
      planWrite('update_elements', {
        updates: [{ id: 'el_aaaaaaaa', look: 'clean' }],
      }),
    );
    expect(
      (clean.browserArgs.updates as Array<Record<string, unknown>>)[0].look,
    ).toBe('clean');
  });

  it('refuses an unknown line style or look', () => {
    expect(
      refusal(
        planWrite('update_elements', {
          updates: [{ id: 'el_a', strokeStyle: 'wavy' }],
        }),
      ),
    ).toContain('wavy');
    expect(
      refusal(
        planWrite('update_elements', {
          updates: [{ id: 'el_a', look: 'neon' }],
        }),
      ),
    ).toContain('neon');
  });
});
