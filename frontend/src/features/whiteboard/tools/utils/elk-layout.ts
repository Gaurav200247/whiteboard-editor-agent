import ELK from "elkjs/lib/elk.bundled.js";
import type { ElkNode } from "elkjs/lib/elk-api";
import type { Bounds } from "./bounds";

export interface LayoutNode {
  id: string;
  label: string;
  shape: string;
}

export interface LayoutEdge {
  from: string;
  to: string;
}

export interface Layout {
  positions: Record<string, Bounds>;
  size: { w: number; h: number };
}

const MIN_WIDTH = 140;
const MAX_WIDTH = 320;
const HEIGHT = 70;
const STICKY_SIZE = 120;

/** A box big enough for its label; stickies are square. */
export function nodeSize(node: Pick<LayoutNode, "label" | "shape">): { w: number; h: number } {
  if (node.shape === "sticky") return { w: STICKY_SIZE, h: STICKY_SIZE };
  const w = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, 9 * node.label.length + 40));
  // A diamond needs more room around its text.
  return node.shape === "diamond" ? { w: Math.round(w * 1.25), h: 100 } : { w, h: HEIGHT };
}

const elk = new ELK();

/**
 * Places a graph in layers (ELK's layered algorithm), left to right or top to
 * bottom. Edges to anything outside `nodes`, such as an existing board element,
 * take no part in the layout.
 */
export async function layoutGraph(
  nodes: LayoutNode[],
  edges: LayoutEdge[],
  direction: "right" | "down",
): Promise<Layout> {
  const ids = new Set(nodes.map((n) => n.id));
  const graph: ElkNode = {
    id: "root",
    layoutOptions: {
      "elk.algorithm": "layered",
      "elk.direction": direction === "right" ? "RIGHT" : "DOWN",
      "elk.edgeRouting": "ORTHOGONAL",
      "elk.spacing.nodeNode": "60",
      "elk.layered.spacing.nodeNodeBetweenLayers": "80",
    },
    children: nodes.map((n) => ({ id: n.id, ...toElkSize(nodeSize(n)) })),
    edges: edges
      .filter((e) => ids.has(e.from) && ids.has(e.to))
      .map((e, i) => ({ id: `e${i}`, sources: [e.from], targets: [e.to] })),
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
  return { positions, size: { w: result.width ?? 0, h: result.height ?? 0 } };
}

const toElkSize = (s: { w: number; h: number }) => ({ width: s.w, height: s.h });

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
 * A route between two boxes using only horizontal and vertical segments: a
 * straight line when they line up, otherwise a step halfway between them.
 */
export function routePoints(a: Bounds, b: Bounds): Point[] {
  const { start, end } = connectRects(a, b);
  const horizontal = Math.abs(b.x + b.w / 2 - (a.x + a.w / 2)) >= Math.abs(b.y + b.h / 2 - (a.y + a.h / 2));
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
