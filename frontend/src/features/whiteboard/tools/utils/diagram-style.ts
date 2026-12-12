// The look of what the agent draws: clean (no sketchy wobble), softly coloured, consistent.

/** Soft fill with a stronger outline in the same hue: readable in light and dark, and easy on the eye. */
export const PALETTE = {
  blue: { fill: "#a5d8ff", stroke: "#1971c2", ink: "#0b3a66" },
  green: { fill: "#b2f2bb", stroke: "#2f9e44", ink: "#0b4a1f" },
  yellow: { fill: "#ffec99", stroke: "#f08c00", ink: "#5c3a00" },
  orange: { fill: "#ffd8a8", stroke: "#e8590c", ink: "#6b2a05" },
  red: { fill: "#ffc9c9", stroke: "#e03131", ink: "#6b0f0f" },
  violet: { fill: "#d0bfff", stroke: "#6741d9", ink: "#2e1a6b" },
  teal: { fill: "#96f2d7", stroke: "#099268", ink: "#04402f" },
  pink: { fill: "#fcc2d7", stroke: "#c2255c", ink: "#6b0f35" },
  gray: { fill: "#e9ecef", stroke: "#495057", ink: "#212529" },
  white: { fill: "#ffffff", stroke: "#1e1e1e", ink: "#1e1e1e" },
} as const;

/** Text sizes: titles over labels over small print. Labels carry the diagram, so they are not the default 20. */
export const TYPE = { title: 20, label: 18, small: 14 } as const;
/** Text beside an arrow sits on the board, not on a fill. */
export const EDGE_INK = "#343a40";

export type ColorName = keyof typeof PALETTE;
export const COLOR_NAMES = Object.keys(PALETTE) as ColorName[];

export type NodeShape = "rectangle" | "ellipse" | "diamond" | "sticky";

interface KindStyle {
  shape: NodeShape;
  color: ColorName;
  align?: "left";
}

/** One preset per role a node plays, so the same role always looks the same across diagrams. */
const KINDS: Record<string, KindStyle> = {
  start: { shape: "ellipse", color: "green" },
  end: { shape: "ellipse", color: "red" },
  process: { shape: "rectangle", color: "blue" },
  decision: { shape: "diamond", color: "yellow" },
  data: { shape: "rectangle", color: "teal" },
  service: { shape: "rectangle", color: "blue" },
  external: { shape: "rectangle", color: "gray" },
  actor: { shape: "ellipse", color: "orange" },
  note: { shape: "sticky", color: "yellow" },
  class: { shape: "rectangle", color: "violet", align: "left" },
  entity: { shape: "rectangle", color: "green" },
  state: { shape: "rectangle", color: "blue" },
};

export const NODE_KINDS = Object.keys(KINDS);

const DEFAULT_KIND_FOR_SHAPE: Record<string, string> = {
  rectangle: "process",
  diamond: "decision",
  ellipse: "actor",
  sticky: "note",
};

export interface NodeStyle {
  shape: NodeShape;
  fill: string;
  stroke: string;
  /** The text colour for this fill. */
  ink: string;
  align: "left" | "center";
}

/** Shape and colours for a node from its kind, shape and colour. Anything given explicitly wins over the kind. */
export function nodeStyle(node: {
  kind?: string;
  shape?: string;
  color?: string;
}): NodeStyle {
  if (node.kind !== undefined && !(node.kind in KINDS)) {
    throw new Error(
      `"${node.kind}" is not a kind of node. Use one of: ${NODE_KINDS.join(", ")}.`,
    );
  }
  if (node.color !== undefined && !(node.color in PALETTE)) {
    throw new Error(
      `"${node.color}" is not a colour. Use one of: ${COLOR_NAMES.join(", ")}.`,
    );
  }
  const kind =
    node.kind ?? DEFAULT_KIND_FOR_SHAPE[node.shape ?? "rectangle"] ?? "process";
  const preset = KINDS[kind];
  const color = PALETTE[(node.color as ColorName | undefined) ?? preset.color];
  return {
    shape: (node.shape as NodeShape | undefined) ?? preset.shape,
    fill: color.fill,
    stroke: color.stroke,
    ink: color.ink,
    align: preset.align ?? "center",
  };
}

export const LINE_STYLES = ["solid", "dashed", "dotted"] as const;
export const ARROWHEADS = [
  "arrow",
  "triangle",
  "triangle_outline",
  "diamond",
  "diamond_outline",
  "circle",
  "circle_outline",
  "bar",
  "none",
] as const;

type LineStyle = (typeof LINE_STYLES)[number];
type Arrowhead = Exclude<(typeof ARROWHEADS)[number], "none">;

export interface EdgeStyle {
  strokeStyle: LineStyle;
  startArrowhead: Arrowhead | null;
  endArrowhead: Arrowhead | null;
}

function head(
  value: string | undefined,
  fallback: Arrowhead | null,
): Arrowhead | null {
  if (value === undefined) return fallback;
  if (!(ARROWHEADS as readonly string[]).includes(value)) {
    throw new Error(
      `"${value}" is not an arrowhead. Use one of: ${ARROWHEADS.join(", ")}.`,
    );
  }
  return value === "none" ? null : (value as Arrowhead);
}

/** Line style and arrowheads for an edge. Solid with a plain arrow at the end unless told otherwise. */
export function edgeStyle(edge: {
  style?: string;
  arrowhead?: string;
  startArrowhead?: string;
}): EdgeStyle {
  const style = edge.style ?? "solid";
  if (!(LINE_STYLES as readonly string[]).includes(style)) {
    throw new Error(
      `"${style}" is not a line style. Use one of: ${LINE_STYLES.join(", ")}.`,
    );
  }
  return {
    // A dotted line draws its arrowhead dotted too, which reads as noise; dashed heads stay clean.
    strokeStyle: style === "dotted" ? "dashed" : (style as LineStyle),
    startArrowhead: head(edge.startArrowhead, null),
    endArrowhead: head(edge.arrowhead, "arrow"),
  };
}

/** Clean strokes everywhere the agent draws: straight, not sketchy. */
export const CLEAN = { roughness: 0, strokeWidth: 2 } as const;
/** Excalidraw font families: 2 is a plain sans, 5 the hand-drawn one. */
export const FONT_CLEAN = 6;
export const FONT_SKETCH = 5;
/** Rounded corners that scale with the box. */
export const ROUNDED = { type: 3 } as const;
