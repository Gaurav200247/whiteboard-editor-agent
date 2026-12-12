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

describe('planWrite create_wireframe, modern components', () => {
  it('accepts the new components with their fields', () => {
    const plan = ok(
      planWrite('create_wireframe', {
        device: 'browser',
        accent: 'green',
        components: [
          {
            type: 'navbar',
            text: 'Acme',
            items: ['Product', 'Pricing'],
            label: 'Get started',
          },
          {
            type: 'hero',
            title: 'Build faster',
            text: 'Calm.',
            label: 'Start',
            right: 'Demo',
          },
          { type: 'search', placeholder: 'Search docs' },
          { type: 'chips', items: ['All', 'Open'], active: 0 },
          { type: 'stat', title: 'Revenue', text: '$12k' },
          { type: 'progress', text: 'Storage', value: 62 },
          {
            type: 'list',
            items: ['Orders'],
            icons: ['package'],
            details: ['3 active'],
          },
          { type: 'footer', text: '© Acme', items: ['Privacy'] },
        ],
      }),
    );
    expect(plan.browserArgs.accent).toBe('green');
    expect((plan.browserArgs.components as unknown[]).length).toBe(8);
  });

  it('refuses an unknown accent', () => {
    expect(
      refusal(
        planWrite('create_wireframe', {
          accent: 'neon',
          components: [{ type: 'divider' }],
        }),
      ),
    ).toMatch(/accent/);
  });

  it('allows an outline button and a caption text, and refuses other variants', () => {
    expect(
      ok(
        planWrite('create_wireframe', {
          components: [{ type: 'button', label: 'Back', variant: 'outline' }],
        }),
      ),
    ).toBeDefined();
    expect(
      ok(
        planWrite('create_wireframe', {
          components: [{ type: 'text', text: 'Small print', style: 'caption' }],
        }),
      ),
    ).toBeDefined();
    expect(
      refusal(
        planWrite('create_wireframe', {
          components: [{ type: 'button', label: 'x', variant: 'ghost' }],
        }),
      ),
    ).toMatch(/variant/);
  });

  it('drops icon names it does not know instead of failing the screen, and keeps known ones', () => {
    const plan = ok(
      planWrite('create_wireframe', {
        components: [
          { type: 'card', title: 'Fast', icon: 'unicorn' },
          { type: 'card', title: 'Safe', icon: 'lock' },
        ],
      }),
    );
    expect(plan.browserArgs.components).toEqual([
      { type: 'card', title: 'Fast' },
      { type: 'card', title: 'Safe', icon: 'lock' },
    ]);
  });

  it('keeps a progress value within 0 to 100', () => {
    const plan = ok(
      planWrite('create_wireframe', {
        components: [{ type: 'progress', text: 'A', value: 250 }],
      }),
    );
    expect(
      (plan.browserArgs.components as Array<{ value: number }>)[0].value,
    ).toBe(100);
  });

  it('wants a navbar or header first, and a nav, footer or fab only after the rest', () => {
    expect(
      refusal(
        planWrite('create_wireframe', {
          components: [{ type: 'divider' }, { type: 'navbar', text: 'A' }],
        }),
      ),
    ).toMatch(/navbar.*first/);
    expect(
      refusal(
        planWrite('create_wireframe', {
          components: [{ type: 'footer', text: 'x' }, { type: 'divider' }],
        }),
      ),
    ).toMatch(/footer.*last/);
    expect(
      ok(
        planWrite('create_wireframe', {
          components: [
            { type: 'divider' },
            { type: 'nav', items: ['A', 'B'] },
            { type: 'fab' },
          ],
        }),
      ),
    ).toBeDefined();
  });

  it('refuses a second header, nav or footer', () => {
    expect(
      refusal(
        planWrite('create_wireframe', {
          components: [
            { type: 'divider' },
            { type: 'footer', text: 'a' },
            { type: 'footer', text: 'b' },
          ],
        }),
      ),
    ).toMatch(/one footer/);
  });
});

describe('planWrite create_wireframe, familiar names', () => {
  const comps = (list: unknown[]) =>
    ok(planWrite('create_wireframe', { components: list })).browserArgs
      .components as Array<Record<string, unknown>>;

  it('draws a slider as a progress bar, using its label as the text', () => {
    expect(comps([{ type: 'slider', label: 'Volume', value: 40 }])).toEqual([
      { type: 'progress', text: 'Volume', value: 40 },
    ]);
  });

  it('understands switch, textfield, dropdown and radio as the closest component', () => {
    const out = comps([
      { type: 'switch', label: 'Alerts', on: true },
      { type: 'textfield', label: 'Name' },
      { type: 'dropdown', label: 'Country', placeholder: 'Choose' },
      { type: 'radio', label: 'Monthly', checked: true },
    ]);
    expect(out.map((c) => c.type)).toEqual([
      'toggle',
      'input',
      'input',
      'checkbox',
    ]);
  });

  it('still refuses a name it cannot place', () => {
    expect(
      refusal(
        planWrite('create_wireframe', { components: [{ type: 'carousel' }] }),
      ),
    ).toMatch(/carousel/);
  });
});
