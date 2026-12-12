import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { ExcalidrawElementSkeleton } from "@excalidraw/excalidraw/data/transform";
import {
  buildSceneIndex,
  findEmptySpot,
  resolveElement,
  resolveNear,
  type Bounds,
  type SceneIndex,
} from "../../utils";
import {
  arrowGeometry,
  routePoints,
  type Layout,
} from "../../utils/elk-layout";
import { touch } from "../../utils/touch";
import {
  CLEAN,
  EDGE_INK,
  FONT_CLEAN,
  TYPE,
  ROUNDED,
  edgeStyle,
  nodeStyle,
} from "../../utils/diagram-style";
import { iconFile, type IconFile } from "../../utils/icons";

export interface DiagramNode {
  id: string;
  label: string;
  shape?: string;
  /** The role the node plays (start, decision, data, class...): picks its shape and colour. */
  kind?: string;
  color?: string;
  /** An icon shown above the label (see ICON_NAMES). */
  icon?: string;
}

export interface DiagramEdge {
  from: string;
  to: string;
  label?: string;
  style?: string;
  arrowhead?: string;
  startArrowhead?: string;
}

/** An arrow end that has to be attached to an element already on the board, after conversion. */
export interface ExistingBinding {
  arrowId: string;
  side: "start" | "end";
  elementId: string;
}

/** The even margin, on every side, between a frame and the content it holds. */
export const FRAME_MARGIN = 24;

/** Room reserved around a framed block: exactly the margin its frame has, so blocks placed in turn line up. */
export const FRAME_PADDING = {
  x: FRAME_MARGIN,
  top: FRAME_MARGIN,
  bottom: FRAME_MARGIN,
};

const ICON_SIZE = 44;
const ICON_TOP = 14;

/**
 * A titled frame around content that starts at `origin` and is `size` big. Excalidraw pins a frame's top-left
 * to its children's bounds minus 10 whatever x and y say, so an invisible child spread out to the margin is
 * added: the frame then has the same room on every side, not tight at the top-left and loose at the bottom-right.
 */
export function frameAround(p: {
  name: string;
  children: string[];
  origin: { x: number; y: number };
  size: { w: number; h: number };
  tag: Record<string, unknown>;
  newId: (name: string) => string;
}): ExcalidrawElementSkeleton[] {
  const pad = FRAME_MARGIN - 10;
  const padId = p.newId("frame-pad");
  return [
    {
      type: "rectangle",
      id: padId,
      x: p.origin.x - pad,
      y: p.origin.y - pad,
      width: p.size.w + pad * 2,
      height: p.size.h + pad * 2,
      backgroundColor: "transparent",
      strokeColor: "transparent",
      strokeWidth: 1,
      roughness: 0,
      customData: { ...p.tag, kind: "decor" },
    } as ExcalidrawElementSkeleton,
    {
      type: "frame",
      name: p.name,
      children: [...p.children, padId],
      x: p.origin.x - FRAME_MARGIN,
      y: p.origin.y - FRAME_MARGIN,
      width: p.size.w + FRAME_MARGIN * 2,
      height: p.size.h + FRAME_MARGIN * 2,
      customData: p.tag,
    } as ExcalidrawElementSkeleton,
  ];
}

export const defaultNewId = (name: string): string =>
  `ai-${globalThis.crypto.randomUUID().slice(0, 8)}-${name}`;

interface Endpoint {
  id: string;
  rect: Bounds;
  existing: boolean;
}

const rectOf = (e: ExcalidrawElement): Bounds => ({
  x: e.x,
  y: e.y,
  w: e.width,
  h: e.height,
});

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
  /** Image files the icons need on the board (one per icon and colour). */
  files: IconFile[];
} {
  const files = new Map<string, IconFile>();
  const newId = p.newId ?? defaultNewId;
  const tag = p.runId ? { agentRunId: p.runId } : {};
  const shapeIds: Record<string, string> = {};
  const nodeEndpoints = new Map<string, Endpoint>();
  const skeleton: ExcalidrawElementSkeleton[] = [];

  for (const n of p.nodes) {
    const pos = p.layout.positions[n.id];
    const id = newId(n.id);
    shapeIds[n.id] = id;
    const rect = {
      x: p.origin.x + pos.x,
      y: p.origin.y + pos.y,
      w: pos.w,
      h: pos.h,
    };
    nodeEndpoints.set(n.id, { id, rect, existing: false });
    const style = nodeStyle(n);
    const sticky = style.shape === "sticky";
    // A card with an icon is a rounded box with the icon on top and the label underneath, grouped so they move together.
    const iconic = !!n.icon;
    const group = iconic ? { groupIds: [`grp-${id}`] } : {};
    skeleton.push({
      type: sticky ? "rectangle" : iconic ? "rectangle" : style.shape,
      id,
      x: rect.x,
      y: rect.y,
      width: rect.w,
      height: rect.h,
      ...CLEAN,
      fillStyle: "solid",
      backgroundColor: style.fill,
      strokeColor: style.stroke,
      ...(style.shape === "rectangle" || sticky || iconic
        ? { roundness: ROUNDED }
        : {}),
      ...group,
      ...(n.label
        ? {
            label: {
              text: n.label,
              fontFamily: FONT_CLEAN,
              fontSize: TYPE.label,
              strokeColor: style.ink,
              textAlign: style.align,
              ...(iconic ? { verticalAlign: "bottom", fontSize: 16 } : {}),
            },
          }
        : {}),
      customData: { ...tag, ...(sticky ? { kind: "sticky" } : {}) },
    } as ExcalidrawElementSkeleton);
    if (n.icon) {
      const file = iconFile(n.icon, style.stroke);
      files.set(file.id, file);
      skeleton.push({
        type: "image",
        id: newId(`${n.id}-icon`),
        fileId: file.id,
        status: "saved",
        x: rect.x + (rect.w - ICON_SIZE) / 2,
        y: rect.y + ICON_TOP,
        width: ICON_SIZE,
        height: ICON_SIZE,
        ...group,
        customData: { ...tag, kind: "icon" },
      } as unknown as ExcalidrawElementSkeleton);
    }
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
    // Between two new shapes, ELK has already routed around everything; otherwise fall back to a simple step route.
    const routed =
      !from.existing && !to.existing ? p.layout.routes[i] : undefined;
    const route = arrowGeometry(
      routed
        ? routed.map((pt) => ({ x: pt.x + p.origin.x, y: pt.y + p.origin.y }))
        : routePoints(from.rect, to.rect),
    );
    if (from.existing)
      existingBindings.push({ arrowId, side: "start", elementId: from.id });
    if (to.existing)
      existingBindings.push({ arrowId, side: "end", elementId: to.id });
    skeleton.push({
      type: "arrow",
      id: arrowId,
      ...route,
      ...(from.existing ? {} : { start: { id: from.id } }),
      ...(to.existing ? {} : { end: { id: to.id } }),
      ...CLEAN,
      ...edgeStyle(edge),
      ...(edge.label
        ? {
            label: {
              text: edge.label,
              fontFamily: FONT_CLEAN,
              fontSize: TYPE.small,
              strokeColor: EDGE_INK,
            },
          }
        : {}),
      customData: tag,
    } as ExcalidrawElementSkeleton);
  });

  if (p.frame) {
    skeleton.push(
      ...frameAround({
        name: p.frame,
        children: Object.values(shapeIds),
        origin: p.origin,
        size: p.layout.size,
        tag,
        newId,
      }),
    );
  }

  return { skeleton, existingBindings, shapeIds, files: [...files.values()] };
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
  let nextCreated = [...created];
  let nextCurrent = [...current];
  for (const b of bindings) {
    const key = b.side === "start" ? "startBinding" : "endBinding";
    nextCreated = nextCreated.map((e) =>
      e.id === b.arrowId
        ? touch(e, { [key]: { elementId: b.elementId, focus: 0, gap: 4 } })
        : e,
    );
    nextCurrent = nextCurrent.map((e) => {
      if (e.id !== b.elementId) return e;
      const bound = e.boundElements ?? [];
      if (bound.some((x) => x.id === b.arrowId)) return e;
      return touch(e, {
        boundElements: [...bound, { id: b.arrowId, type: "arrow" }],
      });
    });
  }
  return { created: nextCreated, current: nextCurrent };
}

/**
 * Where a new block of `size` goes: beside a named element, or right of everything,
 * never on top of anything. `pad` is the room a titled frame needs around the block;
 * it is kept clear too, and the returned origin is where the block itself starts.
 */
export function chooseOrigin(
  elements: readonly ExcalidrawElement[],
  size: { w: number; h: number },
  near?: string,
  pad: { x: number; top: number; bottom: number } = { x: 0, top: 0, bottom: 0 },
): { x: number; y: number } {
  const nearBounds = near
    ? rectOf(resolveNear(buildSceneIndex(elements), near).raw)
    : undefined;
  const spot = findEmptySpot(
    elements,
    { w: size.w + pad.x * 2, h: size.h + pad.top + pad.bottom },
    nearBounds,
  );
  return { x: spot.x + pad.x, y: spot.y + pad.top };
}
