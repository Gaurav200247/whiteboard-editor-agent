import type { ToolContext } from "../../types";
import { buildSceneIndex } from "../../utils";
import {
  makeReadHandler,
  summarize,
  type ElementSummary,
} from "../read-context";

/** What the user has selected: label text counts as its shape, and nothing is listed twice. */
export function getSelection(ctx: ToolContext): {
  total: number;
  elements: ElementSummary[];
} {
  const index = buildSceneIndex(ctx.elements);
  const aliases = new Set<string>();
  for (const id of ctx.selectedIds) {
    const alias = index.rawToAlias.get(id);
    if (alias) aliases.add(alias);
  }
  const elements = [...aliases].flatMap((a) => {
    const item = index.byAlias.get(a);
    return item ? [summarize(item)] : [];
  });
  return { total: elements.length, elements };
}

export const getSelectionTool = makeReadHandler(getSelection);
