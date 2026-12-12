import {
  CONFIRM_TOOLS,
  DELETE_ELEMENTS,
  NAMED_COLORS,
  WRITE_TOOLS,
  planWrite,
  slimResult,
} from './tools';

const nodes = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ id: `n${i}`, label: `Node ${i}` }));

const err = (r: ReturnType<typeof planWrite>): string => {
  if (r.ok) throw new Error('expected a refusal');
  return r.error;
};

describe('tool sets', () => {
  it('knows which tools write and which of those ask first', () => {
    expect([...WRITE_TOOLS].sort()).toEqual(
      [
        'add_image',
        'connect',
        'create_diagram',
        'create_frames',
        'create_sequence_diagram',
        'create_wireframe',
        'delete_elements',
        'disconnect',
        'move_into_frame',
        'update_elements',
      ].sort(),
    );
    expect([...CONFIRM_TOOLS].sort()).toEqual(
      [
        'delete_elements',
        'disconnect',
        'move_into_frame',
        'update_elements',
      ].sort(),
    );
    expect(DELETE_ELEMENTS.function.name).toBe('delete_elements');
  });
});

describe('planWrite add_image', () => {
  it('plans a picture search and keeps it out of the confirmation flow', () => {
    const r = planWrite('add_image', {
      query: ' happy ',
      caption: 'Delighted',
      near: 'el_1a2b3c4d',
      size: 'small',
    });
    if (!r.ok) throw new Error(r.error);
    expect(r.plan.browserTool).toBe('add_image');
    expect(r.plan.browserArgs).toEqual({
      query: 'happy',
      caption: 'Delighted',
      near: 'el_1a2b3c4d',
      size: 'small',
    });
    expect(r.plan.targetIds).toEqual([]);
    expect(r.plan.description).toBe('Add a "happy" picture');
    expect(CONFIRM_TOOLS.has('add_image')).toBe(false);
  });

  it('refuses a missing query and an unknown size', () => {
    expect(err(planWrite('add_image', { query: '  ' }))).toMatch(/query/);
    expect(err(planWrite('add_image', { query: 'sad', size: 'huge' }))).toMatch(
      /size/,
    );
  });
});

describe('planWrite create_diagram labels', () => {
  it('refuses a node with no text, so no blank boxes are drawn', () => {
    const r = planWrite('create_diagram', {
      nodes: [
        { id: 'a', label: 'Start' },
        { id: 'b', label: '  ' },
      ],
      edges: [],
    });
    expect(err(r)).toMatch(/label/);
  });
});

describe('planWrite create_diagram', () => {
  it('refuses more than 40 nodes', () => {
    expect(
      err(planWrite('create_diagram', { nodes: nodes(41), edges: [] })),
    ).toContain('40');
  });

  it('refuses more than 80 edges', () => {
    const edges = Array.from({ length: 81 }, () => ({ from: 'n0', to: 'n1' }));
    expect(
      err(planWrite('create_diagram', { nodes: nodes(2), edges })),
    ).toContain('80');
  });

  it('refuses a duplicate node id and names it', () => {
    const dup = [
      { id: 'a', label: 'A' },
      { id: 'a', label: 'B' },
    ];
    expect(
      err(planWrite('create_diagram', { nodes: dup, edges: [] })),
    ).toContain('"a"');
  });

  it('refuses a self-loop', () => {
    const r = planWrite('create_diagram', {
      nodes: [{ id: 'a', label: 'A' }],
      edges: [{ from: 'a', to: 'a' }],
    });
    expect(err(r)).toContain('itself');
  });

  it('refuses an edge to something that is neither a node nor an element', () => {
    const r = planWrite('create_diagram', {
      nodes: [{ id: 'a', label: 'A' }],
      edges: [{ from: 'a', to: 'zz' }],
    });
    expect(err(r)).toContain('"zz"');
  });

  it('accepts an edge to an existing element alias', () => {
    const r = planWrite('create_diagram', {
      nodes: [{ id: 'a', label: 'A' }],
      edges: [{ from: 'a', to: 'el_1a2b3c4d' }],
    });
    expect(r.ok).toBe(true);
  });

  it('plans a valid diagram', () => {
    const r = planWrite('create_diagram', {
      nodes: nodes(3),
      edges: [
        { from: 'n0', to: 'n1' },
        { from: 'n1', to: 'n2', label: 'yes' },
      ],
    });
    if (!r.ok) throw new Error(r.error);
    expect(r.plan.browserTool).toBe('create_diagram');
    expect(r.plan.targetIds).toEqual([]);
    expect(r.plan.description).toBe('Draw a diagram (3 shapes, 2 connections)');
    expect(r.plan.browserArgs.direction).toBe('right');
  });

  it('refuses an unknown shape', () => {
    const r = planWrite('create_diagram', {
      nodes: [{ id: 'a', label: 'A', shape: 'hexagon' }],
      edges: [],
    });
    expect(err(r)).toContain('hexagon');
  });
});

describe('planWrite update_elements', () => {
  it('refuses an update that changes nothing', () => {
    expect(
      err(planWrite('update_elements', { updates: [{ id: 'el_a' }] })),
    ).toContain('nothing to change');
  });

  it('turns colour names into hex and records the targets', () => {
    const r = planWrite('update_elements', {
      updates: [{ id: 'el_a', strokeColor: 'green' }],
    });
    if (!r.ok) throw new Error(r.error);
    expect(r.plan.targetIds).toEqual(['el_a']);
    expect(JSON.stringify(r.plan.browserArgs)).toContain(NAMED_COLORS.green);
  });

  it('refuses a malformed hex colour', () => {
    const r = planWrite('update_elements', {
      updates: [{ id: 'el_a', backgroundColor: '#12345' }],
    });
    expect(err(r)).toContain('#12345');
  });
});

describe('planWrite other writes', () => {
  it('delete_elements refuses an empty list and dedupes ids', () => {
    expect(planWrite('delete_elements', { ids: [] }).ok).toBe(false);
    const r = planWrite('delete_elements', { ids: ['el_a', 'el_a', 'el_b'] });
    if (!r.ok) throw new Error(r.error);
    expect(r.plan.targetIds).toEqual(['el_a', 'el_b']);
    expect(r.plan.description).toBe('Delete 2 elements');
  });

  it('connect and disconnect refuse the same element on both ends', () => {
    expect(planWrite('connect', { from: 'el_a', to: 'el_a' }).ok).toBe(false);
    expect(planWrite('disconnect', { from: 'el_a', to: 'el_a' }).ok).toBe(
      false,
    );
  });

  it('move_into_frame needs a frame', () => {
    expect(planWrite('move_into_frame', { ids: ['el_a'] }).ok).toBe(false);
    expect(
      planWrite('move_into_frame', { ids: ['el_a'], frame: 'Data' }).ok,
    ).toBe(true);
  });

  it('refuses a tool that is not a write', () => {
    expect(planWrite('describe_board', {}).ok).toBe(false);
  });
});

describe('slimResult', () => {
  it('drops geometry and bookkeeping fields at any depth', () => {
    const out = slimResult('read_elements', {
      elements: [{ id: 'el_a', label: 'A', x: 10, y: 20, version: 3, seed: 9 }],
    });
    expect(out).toContain('"label":"A"');
    expect(out).not.toMatch(/"x"|"y"|version|seed/);
  });

  it('notes when a list was cut short', () => {
    const elements = Array.from({ length: 80 }, (_, i) => ({ id: `el_${i}` }));
    const out = JSON.parse(
      slimResult('query_elements', { total: 120, elements }),
    ) as {
      note?: string;
    };
    expect(out.note).toBe('showing 80 of 120');
  });
});
