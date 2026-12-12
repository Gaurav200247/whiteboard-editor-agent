import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { ToolContext, ToolHandler, WriteResult } from "../../types";
import {
  buildSceneIndex,
  normalizeText,
  type Bounds,
  type SceneIndex,
} from "../../utils";
import { touch } from "../../utils/touch";
import {
  arrowsTouching,
  groupedImages,
  labelIdsOf,
  resolveTargets,
} from "./targets";
import { commit, writeContext } from "./write-context";

const INSIDE = 30;
const FRAME_PADDING = { x: 40, top: 60, bottom: 40 };

export interface FrameDeps {
  makeFrame: (name: string, bounds: Bounds) => ExcalidrawElement;
}

const rectOf = (e: ExcalidrawElement): Bounds => ({
  x: e.x,
  y: e.y,
  w: e.width,
  h: e.height,
});

function union(rects: Bounds[]): Bounds {
  const minX = Math.min(...rects.map((r) => r.x));
  const minY = Math.min(...rects.map((r) => r.y));
  const maxX = Math.max(...rects.map((r) => r.x + r.w));
  const maxY = Math.max(...rects.map((r) => r.y + r.h));
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

/**
 * The frame a reference names: an alias must be a live frame, a name must match
 * one frame exactly, and a name nothing matches means a new frame. Two frames
 * with the same name is an error, so elements never go to the wrong one.
 */
function findFrame(index: SceneIndex, ref: string) {
  const wanted = ref.trim();
  if (/^el_[0-9a-f]{8}$/.test(wanted)) {
    const hit = index.byAlias.get(wanted);
    if (!hit || hit.type !== "frame")
      throw new Error(`"${wanted}" is not a frame on the board.`);
    return hit;
  }
  const key = normalizeText(wanted);
  const matches = index.frames.filter((f) => normalizeText(f.label) === key);
  if (matches.length > 1) {
    throw new Error(
      `"${wanted}" is ambiguous: ${matches.map((f) => `${f.alias} (frame ${f.label})`).join(", ")}. Use an id.`,
    );
  }
  return matches[0] ?? null;
}

/** How far to shift a group so it sits inside a frame: not at all when it already does. */
function shiftInto(group: Bounds, frame: Bounds): { dx: number; dy: number } {
  const fit = (start: number, size: number, from: number, span: number) => {
    const lo = from + INSIDE;
    const hi = from + span - INSIDE - size;
    return hi < lo ? lo : Math.min(Math.max(start, lo), hi);
  };
  const inside =
    group.x >= frame.x &&
    group.y >= frame.y &&
    group.x + group.w <= frame.x + frame.w &&
    group.y + group.h <= frame.y + frame.h;
  if (inside) return { dx: 0, dy: 0 };
  return {
    dx: fit(group.x, group.w, frame.x, frame.w) - group.x,
    dy: fit(group.y, group.h, frame.y, frame.h) - group.y,
  };
}

/**
 * Puts elements into a frame: an existing one (found by id or name), moving
 * any that sit outside it, or a new frame wrapped around them.
 */
export function moveIntoFrame(
  ctx: ToolContext,
  args: { ids: string[]; frame: string },
  deps: FrameDeps,
): WriteResult {
  const index = buildSceneIndex(ctx.elements);
  const { items, skipped } = resolveTargets(index, args.ids);
  if (items.some((i) => i.type === "frame")) {
    throw new Error("A frame cannot be moved into another frame.");
  }

  const name = String(args.frame ?? "").trim();
  const existing = findFrame(index, name);
  const group = union(items.map((i) => rectOf(i.raw)));

  const target = existing
    ? existing.raw
    : deps.makeFrame(name, {
        x: group.x - FRAME_PADDING.x,
        y: group.y - FRAME_PADDING.top,
        w: group.w + FRAME_PADDING.x * 2,
        h: group.h + FRAME_PADDING.top + FRAME_PADDING.bottom,
      });
  const { dx, dy } = existing
    ? shiftInto(group, rectOf(target))
    : { dx: 0, dy: 0 };

  const shapeIds = new Set(items.map((i) => i.rawId));
  const moving = new Set(shapeIds);
  for (const id of labelIdsOf(ctx.elements, shapeIds)) moving.add(id);
  for (const id of groupedImages(ctx.elements, shapeIds)) moving.add(id);
  // An arrow between two moved shapes travels with them; one with a free end stays put.
  const inner = arrowsTouching(ctx.elements, shapeIds, "both");
  for (const id of inner) moving.add(id);
  for (const id of labelIdsOf(ctx.elements, new Set(inner))) moving.add(id);

  let elements = ctx.elements.map((e) =>
    moving.has(e.id)
      ? touch(e, { frameId: target.id, x: e.x + dx, y: e.y + dy })
      : e,
  );
  if (!existing) {
    // A frame has to come before what it holds in the element order.
    const first = elements.findIndex((e) => moving.has(e.id));
    elements = [...elements.slice(0, first), target, ...elements.slice(first)];
  }

  const after = buildSceneIndex(elements);
  return {
    elements,
    changedIds: items.map((i) => i.alias),
    createdIds: existing ? [] : [after.rawToAlias.get(target.id) as string],
    summary: {
      frame: name,
      moved: items.map((i) => ({ id: i.alias, label: i.label })),
      skipped,
    },
  };
}

export const moveIntoFrameTool: ToolHandler = async (args) => {
  const { convertToExcalidrawElements } =
    await import("@excalidraw/excalidraw");
  const makeFrame = (name: string, b: Bounds): ExcalidrawElement =>
    convertToExcalidrawElements(
      [
        {
          type: "frame",
          name,
          children: [],
          x: b.x,
          y: b.y,
          width: b.w,
          height: b.h,
        },
      ],
      { regenerateIds: true },
    )[0];
  return commit(
    moveIntoFrame(writeContext(), args as { ids: string[]; frame: string }, {
      makeFrame,
    }),
  );
};
