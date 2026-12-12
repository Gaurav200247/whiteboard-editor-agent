import type { ToolContext } from "../../types";
import { buildSceneIndex, colorName, type ItemType } from "../../utils";
import { makeReadHandler } from "../read-context";

const MAX_LISTED = 80;

export interface DescribeBoardResult {
  counts: Partial<Record<ItemType, number>>;
  frames: Array<{ id: string; name: string; count: number }>;
  elements: Array<{
    id: string;
    type: ItemType;
    label: string;
    frame: string | null;
    color: string;
  }>;
  /** Elements beyond the ones listed. */
  more?: number;
  connections: number;
  note?: string;
}

/** The overview the agents start from: counts, frames, and every shape, sticky and text with its id and label. */
export function describeBoard(ctx: ToolContext): DescribeBoardResult {
  const index = buildSceneIndex(ctx.elements);
  const counts: Partial<Record<ItemType, number>> = {};
  for (const item of index.items)
    counts[item.type] = (counts[item.type] ?? 0) + 1;

  const listable = index.items.filter(
    (i) => i.type !== "arrow" && i.type !== "line" && i.type !== "frame",
  );
  const shown = listable.slice(0, MAX_LISTED);

  return {
    counts,
    frames: index.frames.map((f) => ({
      id: f.alias,
      name: f.label,
      count: index.items.filter(
        (i) =>
          i.type !== "frame" &&
          (i.raw as { frameId?: string | null }).frameId === f.rawId,
      ).length,
    })),
    elements: shown.map((i) => ({
      id: i.alias,
      type: i.type,
      label: i.label,
      frame: i.frame,
      color: colorName(i.color),
    })),
    ...(listable.length > shown.length
      ? { more: listable.length - shown.length }
      : {}),
    connections: index.arrows.length,
    ...(index.items.length === 0 ? { note: "The board is empty." } : {}),
  };
}

export const describeBoardTool = makeReadHandler(describeBoard);
