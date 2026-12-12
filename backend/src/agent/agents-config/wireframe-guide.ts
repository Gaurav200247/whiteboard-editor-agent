/** Worked screens the editor can follow. Each one is checked against the tool's own validation in a test. */
export const WIREFRAME_EXAMPLES: Array<Record<string, unknown>> = [
  {
    device: 'phone',
    accent: 'green',
    title: 'Wallet home',
    components: [
      { type: 'header', text: 'Good morning, Alex', right: 'Edit' },
      {
        type: 'card',
        title: 'Total balance',
        text: '$12,480.50 across 3 accounts',
        icon: 'wallet',
      },
      {
        type: 'row',
        children: [
          { type: 'button', label: 'Send', variant: 'primary' },
          { type: 'button', label: 'Request', variant: 'secondary' },
        ],
      },
      { type: 'chips', items: ['All', 'Income', 'Spending'], active: 0 },
      {
        type: 'list',
        items: ['Groceries', 'Salary', 'Netflix'],
        icons: ['cart', 'wallet', 'play'],
        details: ['Today, 9:12', 'Yesterday', 'Mon'],
      },
      {
        type: 'nav',
        items: ['Home', 'Cards', 'Activity', 'Profile'],
        active: 0,
      },
    ],
  },
  {
    device: 'browser',
    accent: 'indigo',
    title: 'Landing page',
    components: [
      {
        type: 'navbar',
        text: 'Orbit',
        items: ['Product', 'Pricing', 'Docs'],
        label: 'Get started',
      },
      {
        type: 'hero',
        title: 'Ship your product faster',
        text: 'Plan, build and launch with one calm workspace for your whole team.',
        label: 'Start free',
        right: 'Watch demo',
      },
      {
        type: 'row',
        children: [
          { type: 'stat', title: 'Teams', text: '12,000+' },
          { type: 'stat', title: 'Uptime', text: '99.99%' },
          { type: 'stat', title: 'Countries', text: '90' },
        ],
      },
      {
        type: 'row',
        children: [
          {
            type: 'card',
            title: 'Fast',
            text: 'Everything loads in under a second.',
            icon: 'bolt',
          },
          {
            type: 'card',
            title: 'Secure',
            text: 'Encrypted and audited every year.',
            icon: 'lock',
          },
          {
            type: 'card',
            title: 'Together',
            text: 'Comments and live cursors for the team.',
            icon: 'users',
          },
        ],
      },
      {
        type: 'footer',
        text: '© 2025 Orbit Inc.',
        items: ['Privacy', 'Terms', 'Contact'],
      },
    ],
  },
];

/** How a good product designer lays out a screen, for create_wireframe. Appended to the editor's prompt. */
export const WIREFRAME_GUIDE = `Designing UI screens like a product designer (create_wireframe):
- Choose the device from the request: phone for apps, browser for websites and dashboards, tablet only when asked. One screen per call.
- Several screens (all the screens of an app): make one create_wireframe call per screen, in flow order (login, home, detail, settings), each with its own title, the same device and accent, and no "near": they line up in a row on their own. Never create empty frames first; create_wireframe draws its own titled frame.
- Make every app screen full enough to look real: at least 6 components (a header, the main content blocks, one primary button, a nav bar), not just a header and a button.
- Write real content, never placeholders: believable names, numbers and short labels ("Weekly revenue", "$12,480", "Ship order"), not "Lorem ipsum", "Item 1" or "Button".
- Give the screen one purpose and one primary button; make every other action "secondary" or "outline".
- Structure: a header (apps) or navbar (websites) first, the content in the middle, then a nav bar (apps with 3 to 5 destinations, set "active") or a footer (websites) last. Add a "hero" near the top of a landing page.
- Group related things in cards and lists; use a "row" for two to four things side by side (stats, buttons, feature cards). Keep it to 6 to 14 components with generous breathing room, not a dense form.
- Name an "icon" on cards, list rows and nav items where it helps ("icons" has one name per item); the app picks a sensible one from the label when you leave it out.
- Pick an "accent" that suits the product: indigo (default, general and tech), blue (business and finance), green (health, money, eco), orange (food and energy), pink (social and lifestyle).
- Common patterns: login (header, two inputs, one primary button, a secondary link row); home or dashboard (header, summary card or stats, chips, a list, nav); settings (header, grouped toggles and list rows, nav); checkout (header, list of items, a summary card, one primary button); landing page (navbar, hero, stats or feature cards, footer); pricing (navbar, a heading, three cards in a row, footer).
Worked examples (create_wireframe arguments):
${WIREFRAME_EXAMPLES.map((e) => JSON.stringify(e)).join('\n')}`;
