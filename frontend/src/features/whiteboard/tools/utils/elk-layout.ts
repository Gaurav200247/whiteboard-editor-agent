import ELK from "elkjs/lib/elk.bundled.js";
import type { ElkNode } from "elkjs/lib/elk-api";
import type { Bounds } from "./bounds";

export interface LayoutNode {
  id: string;
  label: string;
  shape: string;
  /** The node carries an icon above its label. */
  icon?: boolean;
}

export interface LayoutEdge {
  from: string;
  to: string;
}

export interface Layout {
  positions: Record<string, Bounds>;
  size: { w: number; h: number };
  /** Routed paths for edges between nodes, by the edge index given to layoutGraph; relative to the layout origin. */
  routes: Record<number, Point[]>;
}

const MIN_WIDTH = 140;
const MAX_WIDTH = 320;
const HEIGHT = 70;
const STICKY_SIZE = 120;

/** A box big enough for its label; stickies are square. */
export function nodeSize(
  node: Pick<LayoutNode, "label" | "shape"> & { icon?: boolean },
): { w: number; h: number } {
  if (node.shape === "sticky") return { w: STICKY_SIZE, h: STICKY_SIZE };
  // A label may span lines (a class box lists its members): width follows the longest, height the count.
  const lines = node.label.split("\n");
  const longest = Math.max(...lines.map((l) => l.length));
  const w = Math.min(
    MAX_WIDTH,
    Math.max(node.icon ? 150 : MIN_WIDTH, 9 * longest + 40),
  );
  // A card with an icon stacks the icon over the label.
  const h = node.icon
    ? 84 + lines.length * 22
    : Math.max(HEIGHT, lines.length * 26 + 24);
  // A diamond needs more room around its text.
  return node.shape === "diamond"
    ? { w: Math.round(w * 1.25), h: Math.max(100, h) }
    : { w, h };
}

// Beyond this many nodes a long chain wraps into rows aiming for a screen-like shape, rather than one endless strip.
const WRAP_FROM_NODES = 7;
const WRAP_OPTIONS = {
  "elk.layered.wrapping.strategy": "MULTI_EDGE",
  "elk.aspectRatio": "1.6",
};

const elk = new ELK();

/** Room each arrow needs along the face it meets, so labels and arrowheads side by side do not collide. */
const ARROW_SPREAD = 34;

/**
 * A node's size, made big enough on the side arrows meet it that each gets its own ARROW_SPREAD. ELK shares
 * a face between its arrows, so a hub with three arrows on a short face would have them 17px apart.
 */
function sizeWithArrows(
  node: LayoutNode,
  arrows: number,
  direction: "right" | "down",
): { w: number; h: number } {
  const base = nodeSize(node);
  const need = ARROW_SPREAD * (arrows + 1);
  return direction === "right"
    ? { w: base.w, h: Math.max(base.h, need) }
    : { w: Math.max(base.w, need), h: base.h };
}

/**
 * Places a graph in layers (ELK's layered algorithm), left to right or top to
 * bottom. Edges to anything outside `nodes`, such as an existing board element,
 * take no part in the layout.
 */
export async function runLayout(
  nodes: LayoutNode[],
  edges: LayoutEdge[],
  direction: "right" | "down",
  wrap: boolean,
): Promise<Layout> {
  const ids = new Set(nodes.map((n) => n.id));
  // The most arrows meeting any one side of each node: those going in, or those going out.
  const ins = new Map<string, number>();
  const outs = new Map<string, number>();
  for (const e of edges) {
    if (!ids.has(e.from) || !ids.has(e.to)) continue;
    outs.set(e.from, (outs.get(e.from) ?? 0) + 1);
    ins.set(e.to, (ins.get(e.to) ?? 0) + 1);
  }
  const busiest = new Map(
    nodes.map((n) => [n.id, Math.max(ins.get(n.id) ?? 0, outs.get(n.id) ?? 0)]),
  );
  const graph: ElkNode = {
    id: "root",
    layoutOptions: {
      "elk.algorithm": "layered",
      "elk.direction": direction === "right" ? "RIGHT" : "DOWN",
      "elk.edgeRouting": "ORTHOGONAL",
      // Generous gaps keep routes clear of boxes and of each other in dense diagrams.
      "elk.spacing.nodeNode": "70",
      "elk.layered.spacing.nodeNodeBetweenLayers": "120",
      "elk.spacing.edgeNode": "32",
      "elk.spacing.edgeEdge": "40",
      "elk.layered.spacing.edgeNodeBetweenLayers": "32",
      "elk.layered.spacing.edgeEdgeBetweenLayers": "40",
      "elk.layered.nodePlacement.strategy": "NETWORK_SIMPLEX",
      "elk.layered.crossingMinimization.strategy": "LAYER_SWEEP",
      ...(wrap ? WRAP_OPTIONS : {}),
    },
    children: nodes.map((n) => ({
      id: n.id,
      ...toElkSize(sizeWithArrows(n, busiest.get(n.id) ?? 0, direction)),
    })),
    edges: edges.flatMap((e, i) =>
      ids.has(e.from) && ids.has(e.to)
        ? [{ id: `e${i}`, sources: [e.from], targets: [e.to] }]
        : [],
    ),
  };
  const result = await elk.layout(graph);

  const positions: Record<string, Bounds> = {};
  for (const child of result.children ?? []) {
    positions[child.id] = {
      x: child.x ?? 0,
      y: child.y ?? 0,
      w: child.width ?? 0,
      h: child.height ?? 0,
    };
  }
  const routes: Record<number, Point[]> = {};
  for (const edge of result.edges ?? []) {
    const section = edge.sections?.[0];
    if (!section) continue;
    routes[Number(edge.id.slice(1))] = orthogonalize(
      [section.startPoint, ...(section.bendPoints ?? []), section.endPoint].map(
        (p) => ({ x: p.x, y: p.y }),
      ),
    );
  }
  return {
    positions,
    size: { w: result.width ?? 0, h: result.height ?? 0 },
    routes,
  };
}

const toElkSize = (s: { w: number; h: number }) => ({
  width: s.w,
  height: s.h,
});

/** The start and end of a straight arrow between two boxes, on the sides that face each other. */
export function connectRects(
  a: Bounds,
  b: Bounds,
): { start: { x: number; y: number }; end: { x: number; y: number } } {
  const dx = b.x + b.w / 2 - (a.x + a.w / 2);
  const dy = b.y + b.h / 2 - (a.y + a.h / 2);
  if (Math.abs(dx) >= Math.abs(dy)) {
    return {
      start: { x: dx >= 0 ? a.x + a.w : a.x, y: a.y + a.h / 2 },
      end: { x: dx >= 0 ? b.x : b.x + b.w, y: b.y + b.h / 2 },
    };
  }
  return {
    start: { x: a.x + a.w / 2, y: dy >= 0 ? a.y + a.h : a.y },
    end: { x: b.x + b.w / 2, y: dy >= 0 ? b.y : b.y + b.h },
  };
}

export interface Point {
  x: number;
  y: number;
}

/**
 * Makes a route use only horizontal and vertical segments. A slanted segment becomes a step halfway
 * across, leaving along the way it mostly travels, and repeated points are dropped. Ends never move.
 */
export function orthogonalize(route: Point[]): Point[] {
  if (route.length === 0) return route;
  const out: Point[] = [route[0]];
  for (const next of route.slice(1)) {
    const prev = out[out.length - 1];
    const dx = Math.abs(next.x - prev.x);
    const dy = Math.abs(next.y - prev.y);
    if (dx < 1 && dy < 1) continue;
    if (dx >= 1 && dy >= 1) {
      if (dy >= dx) {
        const midY = (prev.y + next.y) / 2;
        out.push({ x: prev.x, y: midY }, { x: next.x, y: midY });
      } else {
        const midX = (prev.x + next.x) / 2;
        out.push({ x: midX, y: prev.y }, { x: midX, y: next.y });
      }
    }
    out.push(next);
  }
  return out;
}

/**
 * A route between two boxes using only horizontal and vertical segments: a
 * straight line when they line up, otherwise a step halfway between them.
 */
export function routePoints(a: Bounds, b: Bounds): Point[] {
  const { start, end } = connectRects(a, b);
  const horizontal =
    Math.abs(b.x + b.w / 2 - (a.x + a.w / 2)) >=
    Math.abs(b.y + b.h / 2 - (a.y + a.h / 2));
  if (horizontal) {
    if (Math.abs(start.y - end.y) < 1) return [start, end];
    const midX = (start.x + end.x) / 2;
    return [start, { x: midX, y: start.y }, { x: midX, y: end.y }, end];
  }
  if (Math.abs(start.x - end.x) < 1) return [start, end];
  const midY = (start.y + end.y) / 2;
  return [start, { x: start.x, y: midY }, { x: end.x, y: midY }, end];
}

/** The fields an Excalidraw arrow needs for a route: where it starts, its points relative to that, and its size. */
export function arrowGeometry(route: Point[]): {
  x: number;
  y: number;
  points: Array<[number, number]>;
  width: number;
  height: number;
} {
  const [first] = route;
  const xs = route.map((p) => p.x);
  const ys = route.map((p) => p.y);
  return {
    x: first.x,
    y: first.y,
    points: route.map((p) => [p.x - first.x, p.y - first.y]),
    width: Math.max(...xs) - Math.min(...xs),
    height: Math.max(...ys) - Math.min(...ys),
  };
}

// Wrapping suits a plain chain (one edge crosses each wrap). Any branch or merge makes links cross a wrap and
// loop around the outside of the whole diagram, so only a chain wraps.
const SCREEN_RATIO = 1.6;

/** Long enough to be worth wrapping, and a single chain: every node has at most one link in and one out. */
export function shouldWrap(nodes: LayoutNode[], edges: LayoutEdge[]): boolean {
  if (nodes.length <= WRAP_FROM_NODES) return false;
  const ids = new Set(nodes.map((n) => n.id));
  const inside = edges.filter((e) => ids.has(e.from) && ids.has(e.to));
  const outs = new Map<string, number>();
  const ins = new Map<string, number>();
  for (const e of inside) {
    outs.set(e.from, (outs.get(e.from) ?? 0) + 1);
    ins.set(e.to, (ins.get(e.to) ?? 0) + 1);
  }
  return [...outs.values(), ...ins.values()].every((n) => n <= 1);
}

const distanceFromScreenShape = (size: { w: number; h: number }) =>
  Math.abs(Math.log(size.w / Math.max(size.h, 1) / SCREEN_RATIO));

/**
 * Lays out a diagram. Small ones follow the requested direction. Bigger sparse
 * ones wrap into rows; bigger dense ones are laid out both ways and the shape
 * closer to a screen wins.
 */
export async function layoutGraph(
  nodes: LayoutNode[],
  edges: LayoutEdge[],
  direction: "right" | "down",
): Promise<Layout> {
  if (shouldWrap(nodes, edges)) return runLayout(nodes, edges, direction, true);
  if (nodes.length <= WRAP_FROM_NODES)
    return runLayout(nodes, edges, direction, false);

  const other = direction === "right" ? "down" : "right";
  const [asked, alternative] = await Promise.all([
    runLayout(nodes, edges, direction, false),
    runLayout(nodes, edges, other, false),
  ]);
  return distanceFromScreenShape(alternative.size) <
    distanceFromScreenShape(asked.size)
    ? alternative
    : asked;
}
