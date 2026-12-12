import type { ToolContext } from "../../types";
import { buildSceneIndex, resolveElement, type ItemType } from "../../utils";
import { makeReadHandler, neighbours } from "../read-context";

const MAX_IDS = 30;

export interface ElementDetail {
  id: string;
  type: ItemType;
  label: string;
  frame: string | null;
  size: { w: number; h: number };
  strokeColor: string;
  backgroundColor: string;
  fillStyle: string;
  strokeWidth: number;
  /** Aliases of the elements joined to this one by an arrow. */
  boundTo: string[];
}

interface Styled {
  width: number;
  height: number;
  strokeColor: string;
  backgroundColor: string;
  fillStyle: string;
  strokeWidth: number;
}

/**
 * Full details for elements named by id or exact label, in the order asked.
 * Unknown ones are listed under `missing`; an ambiguous label is an error, so
 * a change is never confirmed against the wrong element.
 */
export function readElements(
  ctx: ToolContext,
  args: { ids: string[] },
): { elements: ElementDetail[]; missing: string[] } {
  if (!Array.isArray(args.ids))
    throw new Error('"ids" must be a list of element ids.');
  if (args.ids.length > MAX_IDS)
    throw new Error(`Read at most ${MAX_IDS} elements at a time.`);

  const index = buildSceneIndex(ctx.elements);
  const elements: ElementDetail[] = [];
  const missing: string[] = [];

  for (const ref of args.ids) {
    let item;
    try {
      item = resolveElement(index, String(ref));
    } catch (err) {
      if (err instanceof Error && err.message.includes("ambiguous")) throw err;
      missing.push(String(ref));
      continue;
    }
    const raw = item.raw as unknown as Styled;
    elements.push({
      id: item.alias,
      type: item.type,
      label: item.label,
      frame: item.frame,
      size: { w: Math.round(raw.width), h: Math.round(raw.height) },
      strokeColor: raw.strokeColor,
      backgroundColor: raw.backgroundColor,
      fillStyle: raw.fillStyle,
      strokeWidth: raw.strokeWidth,
      boundTo: neighbours(index, item),
    });
  }
  return { elements, missing };
}

export const readElementsTool = makeReadHandler(readElements);
