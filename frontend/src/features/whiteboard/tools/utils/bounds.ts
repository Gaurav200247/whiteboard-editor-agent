import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";

export interface Bounds {
  x: number;
  y: number;
  w: number;
  h: number;
}

const GAP = 120;
const CLEARANCE = 20;
const STEP = 40;
const MAX_STEPS = 100;
// Connectors span areas that other shapes legitimately cross. Frames are NOT ignored: a new diagram must not land inside one.
const IGNORED_FOR_OVERLAP = new Set(["arrow", "line"]);

export function rectsOverlap(a: Bounds, b: Bounds, pad = 0): boolean {
  return (
    a.x < b.x + b.w + pad &&
    a.x + a.w + pad > b.x &&
    a.y < b.y + b.h + pad &&
    a.y + a.h + pad > b.y
  );
}

function boundsOf(e: ExcalidrawElement): Bounds {
  return { x: e.x, y: e.y, w: e.width, h: e.height };
}

/** The box around every live element, or null when the board is empty. */
export function sceneBounds(
  elements: readonly ExcalidrawElement[],
): Bounds | null {
  const live = elements.filter((e) => !e.isDeleted);
  if (!live.length) return null;
  const minX = Math.min(...live.map((e) => e.x));
  const minY = Math.min(...live.map((e) => e.y));
  const maxX = Math.max(...live.map((e) => e.x + e.width));
  const maxY = Math.max(...live.map((e) => e.y + e.height));
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

/**
 * A spot directly under `near`, centred on it and moving down until clear. A picture lands under the
 * thing it belongs to this way, where a spot to its right can fall under a neighbour.
 */
export function findSpotBelow(
  elements: readonly ExcalidrawElement[],
  size: { w: number; h: number },
  near: Bounds,
): { x: number; y: number } {
  const obstacles = elements
    .filter((e) => !e.isDeleted && !IGNORED_FOR_OVERLAP.has(e.type))
    .map(boundsOf);
  const x = near.x + near.w / 2 - size.w / 2;
  for (let i = 0; i < MAX_STEPS; i++) {
    const y = near.y + near.h + 24 + i * STEP;
    if (
      !obstacles.some((o) =>
        rectsOverlap({ x, y, w: size.w, h: size.h }, o, CLEARANCE),
      )
    )
      return { x, y };
  }
  return findEmptySpot(elements, size, near);
}

/**
 * Where a new block of `size` can go without covering anything: beside `near`
 * when given (moving down until clear), otherwise to the right of all content.
 */
export function findEmptySpot(
  elements: readonly ExcalidrawElement[],
  size: { w: number; h: number },
  near?: Bounds,
): { x: number; y: number } {
  const all = sceneBounds(elements);
  if (!all) return { x: 0, y: 0 };

  const rightOfEverything = { x: all.x + all.w + GAP, y: all.y };
  if (!near) return rightOfEverything;

  const obstacles = elements
    .filter((e) => !e.isDeleted && !IGNORED_FOR_OVERLAP.has(e.type))
    .map(boundsOf);
  const x = near.x + near.w + GAP;
  for (let i = 0; i < MAX_STEPS; i++) {
    const y = near.y + i * STEP;
    const candidate = { x, y, w: size.w, h: size.h };
    if (!obstacles.some((o) => rectsOverlap(candidate, o, CLEARANCE))) {
      return { x, y };
    }
  }
  return rightOfEverything;
}
