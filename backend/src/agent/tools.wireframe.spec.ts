import { CONFIRM_TOOLS, WRITE_TOOLS, planWrite } from './tools';

const ok = (r: ReturnType<typeof planWrite>) => {
  if (!r.ok) throw new Error(r.error);
  return r.plan;
};
const refusal = (r: ReturnType<typeof planWrite>): string => {
  if (r.ok) throw new Error('expected a refusal');
  return r.error;
};

const login = [
  { type: 'header', text: 'Sign in', left: 'back' },
  { type: 'text', text: 'Welcome back', style: 'heading' },
  { type: 'input', label: 'Email', placeholder: 'you@example.com' },
  { type: 'input', label: 'Password' },
  { type: 'button', label: 'Sign in', variant: 'primary' },
  {
    type: 'row',
    children: [
      { type: 'text', text: 'Forgot?' },
      { type: 'button', label: 'Help' },
    ],
  },
];

describe('planWrite create_wireframe', () => {
  it('plans a screen, and draws without asking first', () => {
    const plan = ok(
      planWrite('create_wireframe', {
        device: 'phone',
        title: 'Login',
        components: login,
      }),
    );
    expect(plan.browserTool).toBe('create_wireframe');
    expect(plan.browserArgs).toMatchObject({ device: 'phone', title: 'Login' });
    expect((plan.browserArgs.components as unknown[]).length).toBe(6);
    expect(plan.targetIds).toEqual([]);
    expect(plan.description).toBe('Draw a phone wireframe (6 components)');
    expect(WRITE_TOOLS.has('create_wireframe')).toBe(true);
    expect(CONFIRM_TOOLS.has('create_wireframe')).toBe(false);
  });

  it('defaults the device to a phone', () => {
    const plan = ok(planWrite('create_wireframe', { components: login }));
    expect(plan.browserArgs.device).toBe('phone');
  });

  it('refuses an unknown device, no components and too many', () => {
    expect(
      refusal(
        planWrite('create_wireframe', { device: 'watch', components: login }),
      ),
    ).toMatch(/device/);
    expect(refusal(planWrite('create_wireframe', { components: [] }))).toMatch(
      /at least 1/,
    );
    const many = Array.from({ length: 31 }, () => ({ type: 'divider' }));
    expect(
      refusal(planWrite('create_wireframe', { components: many })),
    ).toMatch(/at most 30/);
  });

  it('refuses an unknown component type and a component missing its text', () => {
    expect(
      refusal(
        planWrite('create_wireframe', { components: [{ type: 'carousel' }] }),
      ),
    ).toMatch(/carousel/);
    expect(
      refusal(
        planWrite('create_wireframe', { components: [{ type: 'button' }] }),
      ),
    ).toMatch(/button.*label/);
    expect(
      refusal(
        planWrite('create_wireframe', {
          components: [{ type: 'list', items: [] }],
        }),
      ),
    ).toMatch(/list.*items/);
  });

  it('refuses a row inside a row, and a header that is not the first thing', () => {
    expect(
      refusal(
        planWrite('create_wireframe', {
          components: [
            {
              type: 'row',
              children: [{ type: 'row', children: [{ type: 'divider' }] }],
            },
          ],
        }),
      ),
    ).toMatch(/row/);
    expect(
      refusal(
        planWrite('create_wireframe', {
          components: [{ type: 'divider' }, { type: 'header', text: 'Late' }],
        }),
      ),
    ).toMatch(/header.*first/);
  });

  it('refuses a nav bar that is not the last thing', () => {
    expect(
      refusal(
        planWrite('create_wireframe', {
          components: [
            { type: 'nav', items: ['Home', 'Me'] },
            { type: 'divider' },
          ],
        }),
      ),
    ).toMatch(/nav.*last/);
  });

  it('drops fields a component does not use, and keeps the ones it does', () => {
    const plan = ok(
      planWrite('create_wireframe', {
        components: [
          {
            type: 'button',
            label: ' Go ',
            variant: 'secondary',
            junk: 1,
            items: ['x'],
          },
        ],
      }),
    );
    expect(plan.browserArgs.components).toEqual([
      { type: 'button', label: 'Go', variant: 'secondary' },
    ]);
  });
});
