import { CONFIRM_TOOLS, WRITE_TOOLS, planWrite } from './tools';

const ok = (r: ReturnType<typeof planWrite>) => {
  if (!r.ok) throw new Error(r.error);
  return r.plan;
};
const refusal = (r: ReturnType<typeof planWrite>): string => {
  if (r.ok) throw new Error('expected a refusal');
  return r.error;
};

describe('planWrite create_frames', () => {
  it('plans a set of titled frames, and draws without asking first', () => {
    const plan = ok(
      planWrite('create_frames', {
        frames: [
          { title: 'Went well', notes: ['Shipped on time'] },
          { title: 'Needs work' },
          { title: ' Ideas ' },
        ],
        direction: 'column',
      }),
    );
    expect(plan.browserTool).toBe('create_frames');
    expect(plan.browserArgs).toEqual({
      frames: [
        { title: 'Went well', notes: ['Shipped on time'] },
        { title: 'Needs work' },
        { title: 'Ideas' },
      ],
      direction: 'column',
    });
    expect(plan.targetIds).toEqual([]);
    expect(plan.description).toBe('Draw 3 frames');
    expect(WRITE_TOOLS.has('create_frames')).toBe(true);
    expect(CONFIRM_TOOLS.has('create_frames')).toBe(false);
  });

  it('lays out in a row unless told otherwise', () => {
    const plan = ok(planWrite('create_frames', { frames: [{ title: 'A' }] }));
    expect(plan.browserArgs.direction).toBe('row');
    expect(plan.description).toBe('Draw 1 frame');
  });

  it('refuses no frames, too many, a missing title and a bad direction', () => {
    expect(refusal(planWrite('create_frames', { frames: [] }))).toMatch(
      /at least 1/,
    );
    const many = Array.from({ length: 9 }, (_, i) => ({ title: `F${i}` }));
    expect(refusal(planWrite('create_frames', { frames: many }))).toMatch(
      /at most 8/,
    );
    expect(
      refusal(planWrite('create_frames', { frames: [{ title: ' ' }] })),
    ).toMatch(/title/);
    expect(
      refusal(
        planWrite('create_frames', {
          frames: [{ title: 'A' }],
          direction: 'diagonal',
        }),
      ),
    ).toMatch(/direction/);
  });

  it('keeps at most 6 non-empty notes per frame', () => {
    const plan = ok(
      planWrite('create_frames', {
        frames: [
          { title: 'A', notes: ['1', ' ', '2', '3', '4', '5', '6', '7'] },
        ],
      }),
    );
    expect(
      (plan.browserArgs.frames as Array<{ notes: string[] }>)[0].notes,
    ).toEqual(['1', '2', '3', '4', '5', '6']);
  });
});
