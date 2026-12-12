import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { ExcalidrawElementSkeleton } from "@excalidraw/excalidraw/data/transform";
import {
  buildSceneIndex,
  findEmptySpot,
  resolveElement,
  type Bounds,
  type SceneIndex,
} from "../../utils";
import { connectRects, type Layout } from "../../utils/elk-layout";

export interface DiagramNode {
  id: string;
  label: string;
  shape: string;
}

export interface DiagramEdge {
  from: string;
  to: string;
  label?: string;
}

/** An arrow end that has to be attached to an element already on the board, after conversion. */
export interface ExistingBinding {
  arrowId: string;
  side: "start" | "end";
  elementId: string;
}

export const STICKY_COLOR = "#ffec99";
const FRAME_PADDING = { x: 30, top: 60, bottom: 30 };

export const defaultNewId = (name: string): string =>
  `ai-${globalThis.crypto.randomUUID().slice(0, 8)}-${name}`;

interface Endpoint {
  id: string;
  rect: Bounds;
  existing: boolean;
}

const rectOf = (e: ExcalidrawElement): Bounds => ({ x: e.x, y: e.y, w: e.width, h: e.height });

/**
 * Excalidraw skeletons for a diagram: shapes at their laid-out positions, and
 * arrows between them. Arrows to elements already on the board are returned as
 * `existingBindings`, because the converter can only bind elements it creates.
 */
export function buildDiagramSkeleton(p: {
  layout: Layout;
  nodes: DiagramNode[];
  edges: DiagramEdge[];
  origin: { x: number; y: number };
  existing: SceneIndex;
  frame?: string;
  runId?: string;
  newId?: (name: string) => string;
}): {
  skeleton: ExcalidrawElementSkeleton[];
  existingBindings: ExistingBinding[];
  /** Diagram node id to the id of the shape created for it. */
  shapeIds: Record<string, string>;
} {
  const newId = p.newId ?? defaultNewId;
  const tag = p.runId ? { agentRunId: p.runId } : {};
  const shapeIds: Record<string, string> = {};
  const nodeEndpoints = new Map<string, Endpoint>();
  const skeleton: ExcalidrawElementSkeleton[] = [];

  for (const n of p.nodes) {
    const pos = p.layout.positions[n.id];
    const id = newId(n.id);
    shapeIds[n.id] = id;
    const rect = { x: p.origin.x + pos.x, y: p.origin.y + pos.y, w: pos.w, h: pos.h };
    nodeEndpoints.set(n.id, { id, rect, existing: false });
    const sticky = n.shape === "sticky";
    skeleton.push({
      type: sticky ? "rectangle" : (n.shape as "rectangle" | "ellipse" | "diamond"),
      id,
      x: rect.x,
      y: rect.y,
      width: rect.w,
      height: rect.h,
      ...(n.label ? { label: { text: n.label } } : {}),
      ...(sticky ? { backgroundColor: STICKY_COLOR, fillStyle: "solid", roughness: 0 } : {}),
      customData: { ...tag, ...(sticky ? { kind: "sticky" } : {}) },
    } as ExcalidrawElementSkeleton);
  }

  const endpoint = (ref: string): Endpoint => {
    const own = nodeEndpoints.get(ref);
    if (own) return own;
    try {
      const item = resolveElement(p.existing, ref);
      return { id: item.rawId, rect: rectOf(item.raw), existing: true };
    } catch {
      throw new Error(
        `Unknown element "${ref}" in edge. Use a node id from this diagram or an existing element id.`,
      );
    }
  };

  const existingBindings: ExistingBinding[] = [];
  p.edges.forEach((edge, i) => {
    const from = endpoint(edge.from);
    const to = endpoint(edge.to);
    const arrowId = newId(`edge${i}`);
    const { start, end } = connectRects(from.rect, to.rect);
    if (from.existing) existingBindings.push({ arrowId, side: "start", elementId: from.id });
    if (to.existing) existingBindings.push({ arrowId, side: "end", elementId: to.id });
    skeleton.push({
      type: "arrow",
      id: arrowId,
      x: start.x,
      y: start.y,
      width: end.x - start.x,
      height: end.y - start.y,
      ...(from.existing ? {} : { start: { id: from.id } }),
      ...(to.existing ? {} : { end: { id: to.id } }),
      ...(edge.label ? { label: { text: edge.label } } : {}),
      customData: tag,
    } as ExcalidrawElementSkeleton);
  });

  if (p.frame) {
    skeleton.push({
      type: "frame",
      name: p.frame,
      children: Object.values(shapeIds),
      x: p.origin.x - FRAME_PADDING.x,
      y: p.origin.y - FRAME_PADDING.top,
      width: p.layout.size.w + FRAME_PADDING.x * 2,
      height: p.layout.size.h + FRAME_PADDING.top + FRAME_PADDING.bottom,
      customData: tag,
    } as ExcalidrawElementSkeleton);
  }

  return { skeleton, existingBindings, shapeIds };
}

/**
 * Attaches new arrows to elements that were already on the board: sets the
 * arrow's binding and lists the arrow on the element. Returns new arrays and
 * leaves its inputs untouched.
 */
export function attachExistingBindings(
  created: readonly ExcalidrawElement[],
  current: readonly ExcalidrawElement[],
  bindings: ExistingBinding[],
): { created: ExcalidrawElement[]; current: ExcalidrawElement[] } {
  const touch = (e: ExcalidrawElement, patch: Record<string, unknown>): ExcalidrawElement =>
    ({
      ...e,
      ...patch,
      version: e.version + 1,
      versionNonce: Math.floor(Math.random() * 2 ** 31),
      updated: Date.now(),
    }) as ExcalidrawElement;

  let nextCreated = [...created];
  let nextCurrent = [...current];
  for (const b of bindings) {
    const key = b.side === "start" ? "startBinding" : "endBinding";
    nextCreated = nextCreated.map((e) =>
      e.id === b.arrowId ? touch(e, { [key]: { elementId: b.elementId, focus: 0, gap: 4 } }) : e,
    );
    nextCurrent = nextCurrent.map((e) => {
      if (e.id !== b.elementId) return e;
      const bound = e.boundElements ?? [];
      if (bound.some((x) => x.id === b.arrowId)) return e;
      return touch(e, { boundElements: [...bound, { id: b.arrowId, type: "arrow" }] });
    });
  }
  return { created: nextCreated, current: nextCurrent };
}

/** Where a new block of `size` goes: beside a named element, or right of everything, never on top of anything. */
export function chooseOrigin(
  elements: readonly ExcalidrawElement[],
  size: { w: number; h: number },
  near?: string,
): { x: number; y: number } {
  const nearBounds = near
    ? rectOf(resolveElement(buildSceneIndex(elements), near).raw)
    : undefined;
  return findEmptySpot(elements, size, nearBounds);
}
