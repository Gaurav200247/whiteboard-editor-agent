// What the user sees for each tool call. Internal tool names never reach the UI.

const LABELS: Record<string, string> = {
  describe_board: "Looked over the board",
  query_elements: "Searched elements",
  find_text: "Searched the board",
  get_connections: "Checked connections",
  read_elements: "Read element details",
  get_selection: "Checked your selection",
  create_diagram: "Drew a diagram",
  create_sequence_diagram: "Drew a sequence diagram",
  add_image: "Added a picture",
  create_wireframe: "Drew a wireframe",
  create_frames: "Drew frames",
  connect: "Connected elements",
  update_elements: "Changed elements",
  move_into_frame: "Grouped into a frame",
  disconnect: "Removed connections",
  delete_elements: "Removed elements",
};

// What a tool is doing while it runs, for the live activity line.
const IN_PROGRESS: Record<string, string> = {
  describe_board: "Looking over the board",
  query_elements: "Searching elements",
  find_text: "Searching the board",
  get_connections: "Checking connections",
  read_elements: "Reading element details",
  get_selection: "Checking your selection",
  create_diagram: "Drawing a diagram",
  create_sequence_diagram: "Drawing a sequence diagram",
  add_image: "Finding a picture",
  create_wireframe: "Drawing a wireframe",
  create_frames: "Drawing frames",
  connect: "Connecting elements",
  update_elements: "Changing elements",
  move_into_frame: "Grouping into a frame",
  disconnect: "Removing connections",
  delete_elements: "Removing elements",
};

/** What a tool is doing right now. */
export function toolActivity(name: string): string {
  return IN_PROGRESS[name] ?? "Working on the board";
}

/** What a tool did, once finished. */
export function toolLabel(name: string): string {
  return LABELS[name] ?? "Worked on the board";
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** The detail shown next to a label: what it searched for or acted on, from its arguments. */
export function toolDetail(args: Record<string, unknown>): string {
  if (Array.isArray(args.nodes)) return plural(args.nodes.length, "shape");
  if (Array.isArray(args.participants)) return `${plural(args.participants.length, "participant")}, ${plural(Array.isArray(args.messages) ? args.messages.length : 0, "message")}`;
  if (Array.isArray(args.updates)) return plural(args.updates.length, "element");
  if (Array.isArray(args.ids)) return plural(args.ids.length, "element");
  if (typeof args.from === "string" && typeof args.to === "string") return `${args.from} → ${args.to}`;
  const text = Array.isArray(args.text) ? args.text.map(String).join(", ") : args.text;
  if (typeof text === "string" && text) return `“${text}”`;
  for (const key of ["element", "connectedTo", "inFrame", "type", "color"] as const) {
    const v = args[key];
    if (typeof v === "string" && v) return v;
  }
  return "";
}
