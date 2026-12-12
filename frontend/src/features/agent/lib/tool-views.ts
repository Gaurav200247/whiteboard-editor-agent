// Turns a tool's full result into something a person can read at a glance: a
// one-line summary and a chip list, list or small table. Built in the browser
// (the backend only echoes a truncated string), then stored on the task.

export interface ToolView {
  summary: string;
  chips?: string[];
  table?: { columns: string[]; rows: string[][]; more: number };
  list?: Array<{ label: string; value: string }>;
}

const MAX_CHIPS = 8;
const MAX_ROWS = 6;

type Obj = Record<string, unknown>;

const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const arr = (v: unknown): Obj[] => (Array.isArray(v) ? v.filter(isObj) : []);
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

/** Labels as chips: the first few, then how many more there were in total. */
function chipsOf(labels: string[], total = labels.length): string[] {
  const named = labels.filter(Boolean);
  const shown = named.slice(0, MAX_CHIPS);
  return total > shown.length ? [...shown, `+${total - shown.length} more`] : shown;
}

const found = (r: Obj): ToolView => {
  const items = arr(r.elements);
  const total = num(r.total) || items.length;
  return {
    summary: total ? `Found ${plural(total, "element")}` : "Found nothing",
    chips: chipsOf(items.map((e) => str(e.label) || str(e.type)), total),
  };
};

const VIEWS: Record<string, (r: Obj, args: Obj) => ToolView> = {
  describe_board: (r) => {
    const items = arr(r.elements);
    const frames = arr(r.frames).length;
    const total = items.length + num(r.more);
    return {
      summary: `${plural(total, "element")}${frames ? ` in ${plural(frames, "frame")}` : ""}, ${plural(num(r.connections), "connection")}`,
      chips: chipsOf(items.map((e) => str(e.label)), total),
    };
  },
  query_elements: found,
  find_text: found,
  get_selection: (r) => {
    const items = arr(r.elements);
    return {
      summary: items.length ? `${plural(items.length, "element")} selected` : "Nothing selected",
      chips: chipsOf(items.map((e) => str(e.label))),
    };
  },
  get_connections: (r) => {
    const out = arr(r.outgoing);
    const into = arr(r.incoming);
    const name = isObj(r.element) ? str(r.element.label) : "";
    return {
      summary: `${name}: ${out.length} out, ${into.length} in`,
      list: [
        ...out.map((c) => ({ label: `→ ${str(c.toLabel)}`, value: str(c.label) })),
        ...into.map((c) => ({ label: `← ${str(c.fromLabel)}`, value: str(c.label) })),
      ],
    };
  },
  read_elements: (r) => {
    const items = arr(r.elements);
    const missing = Array.isArray(r.missing) ? r.missing.length : 0;
    return {
      summary: `${plural(items.length, "element")}${missing ? `, ${missing} not found` : ""}`,
      table: {
        columns: ["Label", "Type", "Frame", "Stroke", "Fill"],
        rows: items
          .slice(0, MAX_ROWS)
          .map((e) => [str(e.label) || "—", str(e.type), str(e.frame) || "—", str(e.strokeColor), str(e.backgroundColor)]),
        more: Math.max(0, items.length - MAX_ROWS),
      },
    };
  },
  create_diagram: (r) => {
    const created = arr(r.created);
    const connections = num(r.connections);
    return {
      summary: `Drew ${plural(created.length, "shape")} and ${plural(connections, "connection")}`,
      chips: chipsOf(created.map((c) => str(c.label))),
    };
  },
  create_sequence_diagram: (r) => {
    const created = arr(r.created);
    return {
      summary: `Drew a sequence diagram: ${plural(num(r.participants), "participant")}, ${plural(num(r.messages), "message")}`,
      chips: chipsOf(created.map((c) => str(c.label))),
    };
  },
  create_frames: (r) => ({ summary: `Drew ${plural(num(r.frames), "frame")}`, chips: chipsOf(arr(r.created).map((c) => str(c.label))) }),
  create_wireframe: (r) => ({ summary: `Drew a ${str(r.device) || "phone"} wireframe: ${plural(num(r.components), "component")}` }),
  add_image: (r) => ({ summary: "Added a picture", chips: chipsOf(arr(r.created).map((c) => str(c.label))) }),
  connect: () => ({ summary: "Connected two elements" }),
  update_elements: (r) => {
    const changed = arr(r.changed);
    return { summary: `Changed ${plural(changed.length, "element")}`, chips: chipsOf(changed.map((c) => str(c.label))) };
  },
  move_into_frame: (r) => {
    const moved = arr(r.moved);
    return { summary: `Moved ${plural(moved.length, "element")} into “${str(r.frame)}”`, chips: chipsOf(moved.map((m) => str(m.label))) };
  },
  disconnect: (r) => ({ summary: `Removed ${plural(num(r.removed), "arrow")}` }),
  delete_elements: (r) => {
    const deleted = arr(r.deleted);
    return { summary: `Deleted ${plural(deleted.length, "element")}`, chips: chipsOf(deleted.map((d) => str(d.label))) };
  },
};

export function toolView(name: string, result: unknown, args: Obj = {}): ToolView {
  try {
    const view = isObj(result) ? VIEWS[name]?.(result, args) : undefined;
    return view ?? { summary: "Done" };
  } catch {
    // An unexpected result shape should not break the panel; the summary just stays generic.
    return { summary: "Done" };
  }
}

// Inputs the model passed, in plain words, minus anything nobody needs to read.
const ARG_LABELS: Record<string, string> = {
  text: "Text",
  type: "Type",
  color: "Colour",
  inFrame: "In frame",
  connectedTo: "Connected to",
  element: "Element",
  from: "From",
  to: "To",
  label: "Label",
  frame: "Frame",
  direction: "Direction",
  near: "Next to",
  limit: "Limit",
  match: "Match",
};

/** The arguments of a call as label/value pairs for the expandable detail. */
export function toolInputs(args: Obj): Array<{ label: string; value: string }> {
  const rows: Array<{ label: string; value: string }> = [];
  for (const [key, label] of Object.entries(ARG_LABELS)) {
    const v = args[key];
    if (v === undefined || v === null || v === "") continue;
    rows.push({ label, value: Array.isArray(v) ? v.map(String).join(", ") : String(v) });
  }
  if (Array.isArray(args.nodes)) rows.push({ label: "Shapes", value: arr(args.nodes).map((n) => str(n.label)).join(", ") });
  if (Array.isArray(args.edges)) rows.push({ label: "Connections", value: String(args.edges.length) });
  if (Array.isArray(args.ids)) rows.push({ label: "Elements", value: String(args.ids.length) });
  if (Array.isArray(args.updates)) rows.push({ label: "Changes", value: String(args.updates.length) });
  return rows;
}
