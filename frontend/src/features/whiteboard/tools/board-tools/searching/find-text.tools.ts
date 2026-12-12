import type { ToolContext } from "../../types";
import { buildSceneIndex, normalizeText } from "../../utils";
import {
  makeReadHandler,
  summarize,
  type ElementSummary,
} from "../read-context";

const MAX_LISTED = 50;

/** Every element (arrows and frames too) whose label contains the text. */
export function findText(
  ctx: ToolContext,
  args: { text: string },
): { total: number; elements: ElementSummary[] } {
  const wanted = normalizeText(String(args.text ?? ""));
  const found = wanted
    ? buildSceneIndex(ctx.elements).items.filter((i) =>
        normalizeText(i.label).includes(wanted),
      )
    : [];
  return {
    total: found.length,
    elements: found.slice(0, MAX_LISTED).map(summarize),
  };
}

export const findTextTool = makeReadHandler(findText);
