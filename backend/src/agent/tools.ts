import { asText } from '../shared';
import type { ToolDefinition } from './types/agent.types';

// ═══════════════════════════════════════════════════════════════
// LIMITS
// ═══════════════════════════════════════════════════════════════

const MAX_NODES = 40;
const MAX_EDGES = 80;
const MAX_READ_IDS = 30;
const SHAPES = ['rectangle', 'ellipse', 'diamond', 'sticky'] as const;
const DIRECTIONS = ['right', 'down'] as const;
const MAX_PARTICIPANTS = 10;
const MAX_MESSAGES = 40;
// Mirrored in the browser (frontend/.../utils/diagram-style.ts and icons.ts): the two sides share no code.
const KINDS = [
  'start',
  'end',
  'process',
  'decision',
  'data',
  'service',
  'external',
  'actor',
  'note',
  'class',
  'entity',
  'state',
] as const;
const COLOR_NAMES = [
  'blue',
  'green',
  'yellow',
  'orange',
  'red',
  'violet',
  'teal',
  'pink',
  'gray',
  'white',
] as const;
const ICON_NAMES = [
  'server',
  'database',
  'cache',
  'queue',
  'load-balancer',
  'gateway',
  'event-bus',
  'cdn',
  'globe',
  'cloud',
  'upload',
  'client',
  'laptop',
  'phone',
  'monitor',
  'user',
  'users',
  'cart',
  'payment',
  'package',
  'inventory',
  'chart',
  'analytics',
  'settings',
  'worker',
  'auth',
  'lock',
  'key',
  'mail',
  'file',
  'folder',
  'code',
  'api',
  'notification',
  'scheduler',
  'search',
  'compute',
  'storage',
  'workflow',
  'container',
  'microservice',
  'ai',
  'brain',
  'branch',
  'terminal',
  'table',
  'bolt',
  'home',
  'back',
  'chevron',
  'menu',
  'close',
  'plus',
  'heart',
  'star',
  'camera',
  'calendar',
  'message',
  'bookmark',
  'play',
  'pin',
  'image',
  'compass',
  'wallet',
  'grid',
  'check',
  'share',
  'download',
  'edit',
  'filter',
  'eye',
  'video',
  'music',
  'gift',
  'tag',
  'truck',
  'profile',
] as const;
const LINE_STYLES = ['solid', 'dashed', 'dotted'] as const;
const ARROWHEADS = [
  'arrow',
  'triangle',
  'triangle_outline',
  'diamond',
  'diamond_outline',
  'circle',
  'circle_outline',
  'bar',
  'none',
] as const;
const MESSAGE_KINDS = ['sync', 'reply', 'async', 'self'] as const;
const LOOKS = ['clean', 'sketch'] as const;
const oneOf = (list: readonly string[], v: unknown): v is string =>
  typeof v === 'string' && list.includes(v);
const ALIAS = /^el_[0-9a-f]{8}$/;

export const NAMED_COLORS: Record<string, string> = {
  red: '#e03131',
  orange: '#f08c00',
  yellow: '#ffec99',
  green: '#2f9e44',
  teal: '#0c8599',
  blue: '#1971c2',
  violet: '#6741d9',
  pink: '#c2255c',
  gray: '#868e96',
  black: '#1e1e1e',
  white: '#ffffff',
  transparent: 'transparent',
};

// ═══════════════════════════════════════════════════════════════
// TOOL DEFINITIONS — what the model sees
// ═══════════════════════════════════════════════════════════════

function tool(
  name: string,
  description: string,
  properties: Record<string, unknown>,
  required: string[] = [],
): ToolDefinition {
  return {
    type: 'function',
    function: {
      name,
      description,
      parameters: { type: 'object', properties, required },
    },
  };
}

const ID_NOTE = 'Element ids look like el_1a2b3c4d.';
const REF = {
  type: 'string',
  description: `An element id or its exact label. ${ID_NOTE}`,
};
const COLOR = {
  type: 'string',
  description: `A name (${Object.keys(NAMED_COLORS).join(', ')}) or #rrggbb.`,
};

export const DESCRIBE_BOARD = tool(
  'describe_board',
  `Overview of the board: counts by type, the frames, and the shapes, stickies and text with their ids, labels and frames. ${ID_NOTE} Call this first.`,
  {},
);

export const QUERY_ELEMENTS = tool(
  'query_elements',
  `Find elements by type, label text, colour, frame or what they are connected to. Returns ids and labels. ${ID_NOTE}`,
  {
    type: {
      type: 'string',
      enum: [
        'rectangle',
        'ellipse',
        'diamond',
        'text',
        'sticky',
        'frame',
        'arrow',
      ],
    },
    text: {
      description: 'Label text to look for; a list matches any of its values.',
      anyOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }],
    },
    match: {
      type: 'string',
      enum: ['contains', 'equals'],
      description: 'Default contains.',
    },
    color: COLOR,
    inFrame: { type: 'string', description: 'A frame name or id.' },
    connectedTo: REF,
    limit: { type: 'number', description: 'Default 50.' },
  },
);

export const FIND_TEXT = tool(
  'find_text',
  'Find elements whose label or text contains a string.',
  { text: { type: 'string' } },
  ['text'],
);

export const GET_CONNECTIONS = tool(
  'get_connections',
  'The arrows going out of and into one element, with the element at the other end and any arrow label.',
  { element: REF },
  ['element'],
);

export const READ_ELEMENTS = tool(
  'read_elements',
  `Full details (style, size, frame, connected elements) for up to ${MAX_READ_IDS} elements.`,
  { ids: { type: 'array', items: { type: 'string' }, maxItems: MAX_READ_IDS } },
  ['ids'],
);

export const GET_SELECTION = tool(
  'get_selection',
  'The elements the user has selected right now.',
  {},
);

export const CREATE_DIAGRAM = tool(
  'create_diagram',
  `Draw a new diagram (flowchart, architecture, UML class, state machine, ER, org chart). Describe nodes and edges only: positions, colours and routes are worked out for you. Give each node a kind, and an icon when it helps. Up to ${MAX_NODES} nodes and ${MAX_EDGES} edges per call; send the whole diagram in one call. Keep it readable: about one to one-and-a-half edges per node, main flow first. An edge can also point at an existing element by its id.`,
  {
    nodes: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: {
            type: 'string',
            description: 'Your own short id, used by edges.',
          },
          label: { type: 'string' },
          kind: {
            type: 'string',
            enum: [...KINDS],
            description: 'The role the node plays; sets its shape and colour.',
          },
          color: {
            type: 'string',
            enum: [...COLOR_NAMES],
            description: 'Only when colour carries meaning.',
          },
          icon: {
            type: 'string',
            enum: [...ICON_NAMES],
            description: 'Shown above the label, turning the node into a card.',
          },
          shape: {
            type: 'string',
            enum: [...SHAPES],
            description: 'Rarely needed: the kind decides.',
          },
        },
        required: ['id', 'label'],
      },
    },
    edges: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          from: {
            type: 'string',
            description: 'A node id from this call, or an existing element id.',
          },
          to: {
            type: 'string',
            description: 'A node id from this call, or an existing element id.',
          },
          label: { type: 'string' },
          style: {
            type: 'string',
            enum: ['solid', 'dashed'],
            description:
              'Default solid. Dashed for async, optional, return, feedback or monitoring links.',
          },
          arrowhead: {
            type: 'string',
            enum: [...ARROWHEADS],
            description: 'At the "to" end. Default arrow.',
          },
          startArrowhead: {
            type: 'string',
            enum: [...ARROWHEADS],
            description: 'At the "from" end. Default none.',
          },
        },
        required: ['from', 'to'],
      },
    },
    direction: {
      type: 'string',
      enum: [...DIRECTIONS],
      description: 'Default right.',
    },
    frame: {
      type: 'string',
      description: 'Put the diagram in a new frame with this title.',
    },
    near: { ...REF, description: 'Place the diagram beside this element.' },
  },
  ['nodes', 'edges'],
);

export const CREATE_SEQUENCE_DIAGRAM = tool(
  'create_sequence_diagram',
  `Draw a sequence diagram: participants across the top with lifelines, and the messages between them top to bottom in the order given. Use this, not create_diagram, for anything where the order of messages over time matters. Up to ${MAX_PARTICIPANTS} participants and ${MAX_MESSAGES} messages.`,
  {
    title: {
      type: 'string',
      description: 'Put the diagram in a new frame with this title.',
    },
    participants: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: {
            type: 'string',
            description: 'Your own short id, used by messages.',
          },
          label: { type: 'string' },
          kind: {
            type: 'string',
            enum: [...KINDS],
            description:
              'actor for people, data for stores, external for third parties; default service.',
          },
        },
        required: ['id', 'label'],
      },
    },
    messages: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          from: { type: 'string' },
          to: { type: 'string' },
          label: { type: 'string' },
          kind: {
            type: 'string',
            enum: [...MESSAGE_KINDS],
            description:
              'sync (default) is a call, reply is dashed, async is an open arrow, self loops back.',
          },
        },
        required: ['from', 'to'],
      },
    },
    near: { ...REF, description: 'Place the diagram beside this element.' },
  },
  ['participants', 'messages'],
);

export const CONNECT = tool(
  'connect',
  'Draw an arrow between two existing elements.',
  { from: REF, to: REF, label: { type: 'string' } },
  ['from', 'to'],
);

export const UPDATE_ELEMENTS = tool(
  'update_elements',
  'Change the label, colours, line style or look (clean or sketch) of existing elements. Asks the user first.',
  {
    updates: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: REF,
          label: { type: 'string' },
          strokeColor: COLOR,
          backgroundColor: COLOR,
          strokeStyle: {
            type: 'string',
            enum: [...LINE_STYLES],
            description: 'Line style: solid, dashed or dotted.',
          },
          look: {
            type: 'string',
            enum: [...LOOKS],
            description:
              'clean: straight lines and a plain typeface; sketch: hand-drawn.',
          },
        },
        required: ['id'],
      },
    },
  },
  ['updates'],
);

export const MOVE_INTO_FRAME = tool(
  'move_into_frame',
  'Put elements into a frame: an existing frame (id) or a new one (a name). Asks the user first.',
  {
    ids: { type: 'array', items: { type: 'string' } },
    frame: {
      type: 'string',
      description: 'An existing frame id, or the title for a new frame.',
    },
  },
  ['ids', 'frame'],
);

export const DISCONNECT = tool(
  'disconnect',
  'Remove the arrows between two elements. Asks the user first.',
  { from: REF, to: REF },
  ['from', 'to'],
);

const FRAMES_MAX = 8;
const FRAME_NOTES_MAX = 6;

export const CREATE_FRAMES = tool(
  'create_frames',
  `Draw a set of empty titled frames, side by side or stacked: the columns of a retro or kanban board, swimlanes, or one frame per screen. Optional starter sticky notes can go inside each. Use this, never one diagram per column. Up to ${FRAMES_MAX} frames.`,
  {
    frames: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          notes: {
            type: 'array',
            items: { type: 'string' },
            description: `Up to ${FRAME_NOTES_MAX} short sticky notes to start with.`,
          },
        },
        required: ['title'],
      },
    },
    direction: {
      type: 'string',
      enum: ['row', 'column'],
      description: 'row (default) puts frames side by side.',
    },
    near: { ...REF, description: 'Place the frames beside this element.' },
  },
  ['frames'],
);

export const DEVICES = ['phone', 'tablet', 'browser'] as const;
const WF_MAX = 30;
const WF_ROW_MAX = 4;
const WF_TYPES = [
  'header',
  'navbar',
  'text',
  'input',
  'search',
  'button',
  'image',
  'list',
  'tabs',
  'chips',
  'nav',
  'card',
  'stat',
  'progress',
  'toggle',
  'checkbox',
  'avatar',
  'divider',
  'fab',
  'hero',
  'footer',
  'row',
] as const;
/** The fields each component type uses; anything else the model sends is dropped. */
const WF_FIELDS: Record<string, readonly string[]> = {
  header: ['text', 'left', 'right'],
  navbar: ['text', 'items', 'label'],
  text: ['text', 'style'],
  input: ['label', 'placeholder', 'icon'],
  search: ['placeholder'],
  button: ['label', 'variant'],
  image: ['label', 'height'],
  list: ['items', 'icons', 'details'],
  tabs: ['items', 'active'],
  chips: ['items', 'active'],
  nav: ['items', 'icons', 'active'],
  card: ['title', 'text', 'icon'],
  stat: ['title', 'text'],
  progress: ['text', 'value'],
  toggle: ['label', 'on'],
  checkbox: ['label', 'checked'],
  avatar: ['label'],
  divider: [],
  fab: ['icon'],
  hero: ['title', 'text', 'label', 'right'],
  footer: ['text', 'items'],
  row: ['children'],
};
/** The one field a component cannot do without. */
const WF_REQUIRED: Record<string, string> = {
  header: 'text',
  navbar: 'text',
  text: 'text',
  input: 'label',
  button: 'label',
  list: 'items',
  tabs: 'items',
  chips: 'items',
  nav: 'items',
  card: 'title',
  stat: 'title',
  progress: 'text',
  toggle: 'label',
  checkbox: 'label',
  hero: 'title',
  row: 'children',
};
const WF_ENUMS: Record<string, readonly string[]> = {
  variant: ['primary', 'secondary', 'outline'],
  style: ['heading', 'body', 'muted', 'caption'],
  left: ['back', 'menu', 'close'],
  height: ['small', 'medium', 'large'],
};
export const WF_ACCENTS = [
  'indigo',
  'blue',
  'green',
  'orange',
  'pink',
] as const;
/** Pieces pinned to the top (one, and first) or the bottom (after everything else) of a screen. */
const WF_HEAD = ['header', 'navbar'];
const WF_TAIL = ['nav', 'footer', 'fab'];
const WF_TAIL_NAME: Record<string, string> = {
  nav: 'nav bar',
  footer: 'footer',
  fab: 'floating button',
};

export const CREATE_WIREFRAME = tool(
  'create_wireframe',
  `Draw one screen of a modern UI: a phone, tablet or browser window with the components top to bottom. Use it for app screens, web pages and layouts (login, home, dashboard, settings, checkout, landing page), not for flowcharts. Describe components only, with realistic content; the app does all layout and styling. Up to ${WF_MAX} components.`,
  {
    device: {
      type: 'string',
      enum: [...DEVICES],
      description: 'Default phone.',
    },
    accent: {
      type: 'string',
      enum: [...WF_ACCENTS],
      description:
        'Brand colour for buttons, active tabs and icons. Default indigo; pick one that suits the product.',
    },
    title: {
      type: 'string',
      description: 'Screen name, shown on a frame around the wireframe.',
    },
    components: {
      type: 'array',
      description: `Top to bottom. Pinned: header (text = screen title, left back|menu|close, right = a short action) or navbar (text = logo, items = links, label = call to action) comes first; nav (items = tab names, icons, active index), footer (text, items) and fab (icon) come last. Content: text (text, style heading|body|muted|caption), input (label, placeholder, icon), search (placeholder), button (label, variant primary|secondary|outline), image (label, height small|medium|large), list (items, icons = one per item, details = one per item), tabs (items, active), chips (items, active), card (title, text, icon), stat (title = label, text = value), progress (text, value 0-100), toggle (label, on), checkbox (label, checked), avatar (label = a name), divider, hero (title, text, label = main button, right = second button; websites), row (children: up to ${WF_ROW_MAX} simple components side by side). Icons are names such as home, search, profile, settings, cart, message, heart, bell, package, wallet, calendar, chart, pin, camera, bolt, lock, star, gift, truck, mail.`,
      items: {
        type: 'object',
        properties: {
          type: { type: 'string', enum: [...WF_TYPES] },
          text: { type: 'string' },
          label: { type: 'string' },
          title: { type: 'string' },
          placeholder: { type: 'string' },
          variant: { type: 'string', enum: WF_ENUMS.variant },
          style: { type: 'string', enum: WF_ENUMS.style },
          left: { type: 'string', enum: WF_ENUMS.left },
          right: { type: 'string' },
          height: { type: 'string', enum: WF_ENUMS.height },
          icon: { type: 'string' },
          items: { type: 'array', items: { type: 'string' } },
          icons: { type: 'array', items: { type: 'string' } },
          details: { type: 'array', items: { type: 'string' } },
          active: { type: 'number' },
          value: { type: 'number' },
          on: { type: 'boolean' },
          checked: { type: 'boolean' },
          children: { type: 'array', items: { type: 'object' } },
        },
        required: ['type'],
      },
    },
    near: { ...REF, description: 'Place the wireframe beside this element.' },
  },
  ['components'],
);

export const IMAGE_SIZES = ['small', 'medium', 'large'] as const;

export const ADD_IMAGE = tool(
  'add_image',
  'Put one picture on the board, found by a short search such as "happy", "frustrated" or "celebrating". Use it only when the user asks for an image, reaction or emotion; never to decorate a diagram unasked. Give each picture its own call.',
  {
    query: {
      type: 'string',
      description:
        'What to look for: a feeling or a short phrase, 1 to 4 words.',
    },
    caption: {
      type: 'string',
      description: 'Optional short label under the picture.',
    },
    near: {
      ...REF,
      description:
        'Place the picture directly below this element (a frame counts).',
    },
    size: {
      type: 'string',
      enum: [...IMAGE_SIZES],
      description: 'Default medium.',
    },
  },
  ['query'],
);

export const DELETE_ELEMENTS = tool(
  'delete_elements',
  'Delete elements, with their labels and any arrows left dangling. Give every id in one call. Asks the user first.',
  { ids: { type: 'array', items: { type: 'string' } } },
  ['ids'],
);

export const WRITE_TOOLS = new Set([
  'create_frames',
  'create_wireframe',
  'add_image',
  'create_diagram',
  'create_sequence_diagram',
  'connect',
  'update_elements',
  'move_into_frame',
  'disconnect',
  'delete_elements',
]);

/** Writes that change or remove what is already on the board, so the user is asked first. */
export const CONFIRM_TOOLS = new Set([
  'update_elements',
  'move_into_frame',
  'disconnect',
  'delete_elements',
]);

// ═══════════════════════════════════════════════════════════════
// planWrite — validates a write before anything reaches the browser
// ═══════════════════════════════════════════════════════════════

export interface WritePlan {
  browserTool: string;
  browserArgs: Record<string, unknown>;
  /** Existing elements the write touches; read first so the user sees before and after. */
  targetIds: string[];
  description: string;
}

export type PlanResult =
  { ok: true; plan: WritePlan } | { ok: false; error: string };

const refuse = (error: string): PlanResult => ({ ok: false, error });
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

function str(v: unknown): string | null {
  return typeof v === 'string' && v.trim() ? v.trim() : null;
}

function strList(v: unknown): string[] | null {
  if (!Array.isArray(v)) return null;
  const out = v.map(str);
  return out.every((s): s is string => s !== null) ? [...new Set(out)] : null;
}

/** A colour name or #rrggbb as hex, or null when it is neither. */
function toHex(color: unknown): string | null {
  if (typeof color !== 'string') return null;
  const c = color.trim().toLowerCase();
  if (c in NAMED_COLORS) return NAMED_COLORS[c];
  return /^#[0-9a-f]{6}$/.test(c) ? c : null;
}

export function planWrite(tool: string, rawArgs: unknown): PlanResult {
  const args = (rawArgs ?? {}) as Record<string, unknown>;
  switch (tool) {
    case 'create_diagram':
      return planDiagram(args);
    case 'create_sequence_diagram':
      return planSequence(args);
    case 'add_image':
      return planImage(args);
    case 'create_wireframe':
      return planWireframe(args);
    case 'create_frames':
      return planFrames(args);
    case 'connect':
    case 'disconnect': {
      const from = str(args.from);
      const to = str(args.to);
      if (!from || !to) return refuse('Give both "from" and "to".');
      if (from === to) return refuse('"from" and "to" are the same element.');
      const verb = tool === 'connect' ? 'Connect' : 'Disconnect';
      return {
        ok: true,
        plan: {
          browserTool: tool,
          browserArgs: {
            from,
            to,
            ...(str(args.label) ? { label: str(args.label) } : {}),
          },
          targetIds: tool === 'disconnect' ? [from, to] : [],
          description: `${verb} two elements`,
        },
      };
    }
    case 'update_elements':
      return planUpdate(args);
    case 'move_into_frame': {
      const ids = strList(args.ids);
      const frame = str(args.frame);
      if (!ids?.length) return refuse('Give the ids to move.');
      if (!frame)
        return refuse(
          'Give "frame": an existing frame id or a name for a new one.',
        );
      return {
        ok: true,
        plan: {
          browserTool: tool,
          browserArgs: { ids, frame },
          targetIds: ids,
          description: `Move ${plural(ids.length, 'element')} into "${frame}"`,
        },
      };
    }
    case 'delete_elements': {
      const ids = strList(args.ids);
      if (!ids?.length) return refuse('Give the ids to delete.');
      return {
        ok: true,
        plan: {
          browserTool: tool,
          browserArgs: { ids },
          targetIds: ids,
          description: `Delete ${plural(ids.length, 'element')}`,
        },
      };
    }
    default:
      return refuse(`"${tool}" is not a tool that changes the board.`);
  }
}

function planDiagram(args: Record<string, unknown>): PlanResult {
  const nodes = Array.isArray(args.nodes)
    ? (args.nodes as Record<string, unknown>[])
    : null;
  const edges = Array.isArray(args.edges)
    ? (args.edges as Record<string, unknown>[])
    : [];
  if (!nodes?.length) return refuse('Give at least one node.');
  if (nodes.length > MAX_NODES)
    return refuse(`A diagram can have at most ${MAX_NODES} nodes.`);
  if (edges.length > MAX_EDGES)
    return refuse(`A diagram can have at most ${MAX_EDGES} edges.`);

  const ids = new Set<string>();
  const cleanNodes: Array<Record<string, string>> = [];
  for (const n of nodes) {
    const id = str(n.id);
    const label = typeof n.label === 'string' ? n.label : null;
    if (!id || !label?.trim())
      return refuse(
        'Every node needs an "id" and a non-empty "label": a box with no text is not drawn.',
      );
    if (ids.has(id)) return refuse(`Node id "${id}" is used twice.`);
    const node: Record<string, string> = { id, label };
    const choices: Array<[string, readonly string[], string]> = [
      ['shape', SHAPES, 'shape'],
      ['kind', KINDS, 'kind of node'],
      ['color', COLOR_NAMES, 'colour'],
      ['icon', ICON_NAMES, 'icon'],
    ];
    for (const [key, allowed, noun] of choices) {
      if (n[key] === undefined) continue;
      if (!oneOf(allowed, n[key]))
        return refuse(
          `Unknown ${noun} "${asText(n[key])}". Use ${allowed.join(', ')}.`,
        );
      node[key] = n[key];
    }
    ids.add(id);
    cleanNodes.push(node);
  }

  const cleanEdges: Array<Record<string, string>> = [];
  for (const e of edges) {
    const from = str(e.from);
    const to = str(e.to);
    if (!from || !to) return refuse('Every edge needs "from" and "to".');
    if (from === to) return refuse(`Edge "${from}" connects a node to itself.`);
    for (const end of [from, to]) {
      if (!ids.has(end) && !ALIAS.test(end)) {
        return refuse(
          `Edge end "${end}" is neither a node in this diagram nor an existing element id.`,
        );
      }
    }
    const edge: Record<string, string> = { from, to };
    if (str(e.label)) edge.label = str(e.label) as string;
    if (e.style !== undefined) {
      if (!oneOf(LINE_STYLES, e.style))
        return refuse(
          `Unknown line style "${asText(e.style)}". Use ${LINE_STYLES.join(', ')}.`,
        );
      edge.style = e.style;
    }
    for (const key of ['arrowhead', 'startArrowhead'] as const) {
      if (e[key] === undefined) continue;
      if (!oneOf(ARROWHEADS, e[key]))
        return refuse(
          `Unknown arrowhead "${asText(e[key])}". Use ${ARROWHEADS.join(', ')}.`,
        );
      edge[key] = e[key];
    }
    cleanEdges.push(edge);
  }

  const direction = args.direction === 'down' ? 'down' : 'right';
  return {
    ok: true,
    plan: {
      browserTool: 'create_diagram',
      browserArgs: {
        nodes: cleanNodes,
        edges: cleanEdges,
        direction,
        ...(str(args.frame) ? { frame: str(args.frame) } : {}),
        ...(str(args.near) ? { near: str(args.near) } : {}),
      },
      targetIds: [],
      description: `Draw a diagram (${plural(cleanNodes.length, 'shape')}, ${plural(cleanEdges.length, 'connection')})`,
    },
  };
}

type Cleaned =
  { ok: true; value: Record<string, unknown> } | { ok: false; error: string };

/** Names a model reaches for that mean one of ours. */
const WF_ALIASES: Record<string, string> = {
  slider: 'progress',
  switch: 'toggle',
  textfield: 'input',
  text_field: 'input',
  field: 'input',
  textarea: 'input',
  dropdown: 'input',
  select: 'input',
  radio: 'checkbox',
  banner: 'card',
};

function cleanComponent(raw: unknown, inRow: boolean): Cleaned {
  const c = (raw && typeof raw === 'object' ? raw : {}) as Record<
    string,
    unknown
  >;
  const named = typeof c.type === 'string' ? c.type.toLowerCase() : c.type;
  const type = typeof named === 'string' ? (WF_ALIASES[named] ?? named) : named;
  if (!oneOf(WF_TYPES, type))
    return {
      ok: false,
      error: `Unknown component "${asText(type)}". Use ${WF_TYPES.join(', ')}.`,
    };
  if (inRow && ['row', ...WF_HEAD, ...WF_TAIL].includes(type))
    return {
      ok: false,
      error: `A row can only hold simple components, not a ${type}.`,
    };
  const out: Record<string, unknown> = { type };
  for (const field of WF_FIELDS[type]) {
    const v = c[field];
    if (v === undefined || v === null) continue;
    if (field === 'items' || field === 'details') {
      const list = Array.isArray(v) ? v.map(str) : [];
      const items = list.filter((s): s is string => s !== null).slice(0, 8);
      if (items.length) out[field] = items;
    } else if (field === 'icons') {
      // One name per item, in order: an unknown name becomes an empty slot, which the app fills in by guessing from the label.
      const list = Array.isArray(v) ? v.slice(0, 8) : [];
      const names = list.map((n) => (oneOf(ICON_NAMES, n) ? n : ''));
      if (names.some(Boolean)) out.icons = names;
    } else if (field === 'icon') {
      if (oneOf(ICON_NAMES, v)) out.icon = v;
    } else if (field === 'value') {
      if (typeof v === 'number' && Number.isFinite(v))
        out.value = Math.max(0, Math.min(100, v));
    } else if (field === 'children') {
      const list = Array.isArray(v) ? v : [];
      if (list.length > WF_ROW_MAX)
        return {
          ok: false,
          error: `A row can hold at most ${WF_ROW_MAX} components.`,
        };
      const kids: unknown[] = [];
      for (const k of list) {
        const cleaned = cleanComponent(k, true);
        if (!cleaned.ok) return cleaned;
        kids.push(cleaned.value);
      }
      if (kids.length) out.children = kids;
    } else if (field === 'active') {
      if (typeof v === 'number' && Number.isInteger(v) && v >= 0)
        out.active = v;
    } else if (field === 'on' || field === 'checked') {
      if (typeof v === 'boolean') out[field] = v;
    } else if (field in WF_ENUMS) {
      if (!oneOf(WF_ENUMS[field], v))
        return {
          ok: false,
          error: `Unknown ${field} "${asText(v)}" on a ${type}. Use ${WF_ENUMS[field].join(', ')}.`,
        };
      out[field] = v;
    } else if (str(v)) {
      out[field] = str(v);
    }
  }
  const need = WF_REQUIRED[type];
  // The one required text may have been sent under another name (a slider's "label" is a progress bar's "text").
  if (
    need &&
    ['text', 'label', 'title'].includes(need) &&
    out[need] === undefined
  ) {
    const alt = str(c.text) ?? str(c.label) ?? str(c.title);
    if (alt) out[need] = alt;
  }
  if (need && out[need] === undefined)
    return {
      ok: false,
      error: `A ${type} needs ${need === 'items' ? 'items' : need === 'children' ? 'children' : `a ${need}`}.`,
    };
  if (
    typeof out.active === 'number' &&
    Array.isArray(out.items) &&
    out.active >= out.items.length
  )
    delete out.active;
  return { ok: true, value: out };
}

function planWireframe(args: Record<string, unknown>): PlanResult {
  const device = args.device ?? 'phone';
  if (!oneOf(DEVICES, device))
    return refuse(
      `Unknown device "${asText(device)}". Use ${DEVICES.join(', ')}.`,
    );
  const accent = args.accent;
  if (accent !== undefined && !oneOf(WF_ACCENTS, accent))
    return refuse(
      `Unknown accent "${asText(accent)}". Use ${WF_ACCENTS.join(', ')}.`,
    );
  const list = Array.isArray(args.components) ? args.components : [];
  if (list.length < 1) return refuse('Give at least 1 component.');
  if (list.length > WF_MAX)
    return refuse(`A wireframe can have at most ${WF_MAX} components.`);

  const components: Array<Record<string, unknown>> = [];
  for (const raw of list) {
    const cleaned = cleanComponent(raw, false);
    if (!cleaned.ok) return refuse(cleaned.error);
    components.push(cleaned.value);
  }
  for (const [i, c] of components.entries()) {
    const type = c.type as string;
    if (
      components.filter((o) => o.type === type).length > 1 &&
      [...WF_HEAD, ...WF_TAIL].includes(type)
    )
      return refuse(`Use only one ${WF_TAIL_NAME[type] ?? type}.`);
    if (WF_HEAD.includes(type) && i !== 0)
      return refuse(`The ${type} must be the first component.`);
    if (
      WF_TAIL.includes(type) &&
      components.slice(i + 1).some((o) => !WF_TAIL.includes(o.type as string))
    )
      return refuse(
        `A ${WF_TAIL_NAME[type]} must be last, apart from a nav bar, footer or floating button.`,
      );
  }
  return {
    ok: true,
    plan: {
      browserTool: 'create_wireframe',
      browserArgs: {
        device,
        ...(accent !== undefined ? { accent } : {}),
        components,
        ...(str(args.title) ? { title: str(args.title) } : {}),
        ...(str(args.near) ? { near: str(args.near) } : {}),
      },
      targetIds: [],
      description: `Draw a ${device} wireframe (${plural(components.length, 'component')})`,
    },
  };
}

function planFrames(args: Record<string, unknown>): PlanResult {
  const direction = args.direction ?? 'row';
  if (!oneOf(['row', 'column'], direction))
    return refuse(
      `Unknown direction "${asText(direction)}". Use row or column.`,
    );
  const list = Array.isArray(args.frames) ? args.frames : [];
  if (list.length < 1) return refuse('Give at least 1 frame.');
  if (list.length > FRAMES_MAX)
    return refuse(`Draw at most ${FRAMES_MAX} frames at once.`);

  const frames: Array<Record<string, unknown>> = [];
  for (const raw of list) {
    const f = (raw && typeof raw === 'object' ? raw : {}) as Record<
      string,
      unknown
    >;
    const title = str(f.title);
    if (!title) return refuse('Every frame needs a title.');
    const notes = (Array.isArray(f.notes) ? f.notes : [])
      .map(str)
      .filter((s): s is string => s !== null)
      .slice(0, FRAME_NOTES_MAX);
    frames.push({ title, ...(notes.length ? { notes } : {}) });
  }
  return {
    ok: true,
    plan: {
      browserTool: 'create_frames',
      browserArgs: {
        frames,
        direction,
        ...(str(args.near) ? { near: str(args.near) } : {}),
      },
      targetIds: [],
      description: `Draw ${plural(frames.length, 'frame')}`,
    },
  };
}

function planImage(args: Record<string, unknown>): PlanResult {
  const query = str(args.query);
  if (!query) return refuse('Give a "query" to search for.');
  if (args.size !== undefined && !oneOf(IMAGE_SIZES, args.size))
    return refuse(
      `Unknown size "${asText(args.size)}". Use ${IMAGE_SIZES.join(', ')}.`,
    );
  return {
    ok: true,
    plan: {
      browserTool: 'add_image',
      browserArgs: {
        query,
        ...(str(args.caption) ? { caption: str(args.caption) } : {}),
        ...(str(args.near) ? { near: str(args.near) } : {}),
        ...(args.size !== undefined ? { size: args.size } : {}),
      },
      targetIds: [],
      description: `Add a "${query}" picture`,
    },
  };
}

function planSequence(args: Record<string, unknown>): PlanResult {
  const participants = Array.isArray(args.participants)
    ? (args.participants as Record<string, unknown>[])
    : [];
  const messages = Array.isArray(args.messages)
    ? (args.messages as Record<string, unknown>[])
    : [];
  if (participants.length < 2)
    return refuse('A sequence diagram needs at least 2 participants.');
  if (participants.length > MAX_PARTICIPANTS)
    return refuse(
      `A sequence diagram can have at most ${MAX_PARTICIPANTS} participants.`,
    );
  if (!messages.length) return refuse('Give at least one message.');
  if (messages.length > MAX_MESSAGES)
    return refuse(
      `A sequence diagram can have at most ${MAX_MESSAGES} messages.`,
    );

  const ids = new Set<string>();
  const cleanParticipants: Array<Record<string, string>> = [];
  for (const p of participants) {
    const id = str(p.id);
    const label = typeof p.label === 'string' ? p.label : null;
    if (!id || label === null)
      return refuse('Every participant needs an "id" and a "label".');
    if (ids.has(id)) return refuse(`Participant id "${id}" is used twice.`);
    const clean: Record<string, string> = { id, label };
    if (p.kind !== undefined) {
      if (!oneOf(KINDS, p.kind))
        return refuse(
          `Unknown kind "${asText(p.kind)}". Use ${KINDS.join(', ')}.`,
        );
      clean.kind = p.kind;
    }
    ids.add(id);
    cleanParticipants.push(clean);
  }

  const cleanMessages: Array<Record<string, string>> = [];
  for (const m of messages) {
    const from = str(m.from);
    const to = str(m.to);
    for (const end of [from, to]) {
      if (!end || !ids.has(end))
        return refuse(
          `Unknown participant "${end ?? ''}" in a message. Use one of: ${[...ids].join(', ')}.`,
        );
    }
    const clean: Record<string, string> = {
      from: from as string,
      to: to as string,
    };
    if (typeof m.label === 'string' && m.label.trim())
      clean.label = m.label.trim();
    if (m.kind !== undefined) {
      if (!oneOf(MESSAGE_KINDS, m.kind))
        return refuse(
          `Unknown message kind "${asText(m.kind)}". Use ${MESSAGE_KINDS.join(', ')}.`,
        );
      clean.kind = m.kind;
    }
    cleanMessages.push(clean);
  }

  return {
    ok: true,
    plan: {
      browserTool: 'create_sequence_diagram',
      browserArgs: {
        participants: cleanParticipants,
        messages: cleanMessages,
        ...(str(args.title) ? { title: str(args.title) } : {}),
        ...(str(args.near) ? { near: str(args.near) } : {}),
      },
      targetIds: [],
      description: `Draw a sequence diagram (${plural(cleanParticipants.length, 'participant')}, ${plural(cleanMessages.length, 'message')})`,
    },
  };
}

function planUpdate(args: Record<string, unknown>): PlanResult {
  const updates = Array.isArray(args.updates)
    ? (args.updates as Record<string, unknown>[])
    : null;
  if (!updates?.length) return refuse('Give at least one update.');

  const clean: Array<Record<string, unknown>> = [];
  for (const u of updates) {
    const id = str(u.id);
    if (!id) return refuse('Every update needs an "id".');
    const change: Record<string, unknown> = { id };
    if (typeof u.label === 'string') change.label = u.label;
    for (const key of ['strokeColor', 'backgroundColor'] as const) {
      if (u[key] === undefined) continue;
      const hex = toHex(u[key]);
      if (!hex)
        return refuse(
          `"${asText(u[key])}" is not a colour. Use a name or #rrggbb.`,
        );
      change[key] = hex;
    }
    if (u.strokeStyle !== undefined) {
      if (!oneOf(LINE_STYLES, u.strokeStyle))
        return refuse(
          `"${asText(u.strokeStyle)}" is not a line style. Use ${LINE_STYLES.join(', ')}.`,
        );
      change.strokeStyle = u.strokeStyle;
    }
    if (u.look !== undefined) {
      if (!oneOf(LOOKS, u.look))
        return refuse(
          `"${asText(u.look)}" is not a look. Use ${LOOKS.join(', ')}.`,
        );
      change.look = u.look;
    }
    if (Object.keys(change).length === 1)
      return refuse(`Update for "${id}" has nothing to change.`);
    clean.push(change);
  }
  const targetIds = [...new Set(clean.map((c) => c.id as string))];
  return {
    ok: true,
    plan: {
      browserTool: 'update_elements',
      browserArgs: { updates: clean },
      targetIds,
      description: `Change ${plural(targetIds.length, 'element')}`,
    },
  };
}

// ═══════════════════════════════════════════════════════════════
// slimResult — what the model reads back
// ═══════════════════════════════════════════════════════════════

const DROPPED = new Set([
  'x',
  'y',
  'width',
  'height',
  'version',
  'versionNonce',
  'seed',
  'updated',
  'points',
  'boundElements',
  'rawId',
]);

function strip(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(strip);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([k]) => !DROPPED.has(k))
        .map(([k, v]) => [k, strip(v)]),
    );
  }
  return value;
}

export function slimResult(_tool: string, result: unknown): string {
  const slim = strip(result);
  if (slim && typeof slim === 'object' && !Array.isArray(slim)) {
    const r = slim as Record<string, unknown>;
    if (
      typeof r.total === 'number' &&
      Array.isArray(r.elements) &&
      r.elements.length < r.total
    ) {
      r.note = `showing ${r.elements.length} of ${r.total}`;
    }
  }
  return JSON.stringify(slim);
}
