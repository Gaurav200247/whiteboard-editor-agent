import { getBoardApi } from "../../lib/board-api";
import type { ToolContext, ToolHandler } from "../types";
import {
  type BoardItem,
  type ItemType,
  type SceneIndex,
} from "../utils";

/** The live board as a tool sees it; throws a readable error while the editor is still mounting. */
export function readContext(): ToolContext {
  const api = getBoardApi();
  return {
    elements: api.getSceneElements(),
    selectedIds: Object.keys(api.getAppState().selectedElementIds),
  };
}

/** Wraps a pure read core into a handler that reads the live board. */
export function makeReadHandler<A>(
  core: (ctx: ToolContext, args: A) => unknown,
): ToolHandler {
  return (args) => Promise.resolve(core(readContext(), args as A));
}

export interface ElementSummary {
  id: string;
  type: ItemType;
  label: string;
  frame: string | null;
}

export const summarize = (item: BoardItem): ElementSummary => ({
  id: item.alias,
  type: item.type,
  label: item.label,
  frame: item.frame,
});

/** Aliases of the elements an item is joined to by an arrow (or an arrow's two ends). */
export function neighbours(index: SceneIndex, item: BoardItem): string[] {
  if (item.type === "arrow") {
    const link = index.arrows.find((a) => a.alias === item.alias);
    return [link?.from, link?.to].filter((x): x is string => !!x);
  }
  const out = new Set<string>();
  for (const a of index.arrows) {
    if (a.from === item.alias && a.to) out.add(a.to);
    if (a.to === item.alias && a.from) out.add(a.from);
  }
  return [...out];
}
