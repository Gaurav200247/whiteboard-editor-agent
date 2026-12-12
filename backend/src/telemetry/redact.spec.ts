import { redactArgs } from './redact';

describe('redactArgs', () => {
  it('never keeps labels or text the user wrote', () => {
    const out = redactArgs('update_elements', {
      updates: [{ id: 'el_1', label: 'Secret', strokeColor: 'green' }],
    });
    expect(JSON.stringify(out)).not.toContain('Secret');
    expect(out).toEqual({
      updates: { count: 1, fields: ['label', 'strokeColor'] },
    });
  });

  it('reduces a diagram to counts and keeps its direction', () => {
    expect(
      redactArgs('create_diagram', {
        nodes: [{ label: 'A' }, { label: 'B' }],
        edges: [{ from: 'a', to: 'b' }],
        direction: 'right',
      }),
    ).toEqual({ nodes: { count: 2 }, edges: { count: 1 }, direction: 'right' });
  });

  it('turns search text into its length and id lists into counts', () => {
    expect(redactArgs('find_text', { text: 'billing' })).toEqual({
      text: { len: 7 },
    });
    expect(redactArgs('delete_elements', { ids: ['el_a', 'el_b'] })).toEqual({
      ids: { count: 2 },
    });
    expect(
      redactArgs('query_elements', { text: ['auth', 'db'], limit: 5 }),
    ).toEqual({
      text: { count: 2 },
      limit: 5,
    });
  });
});
