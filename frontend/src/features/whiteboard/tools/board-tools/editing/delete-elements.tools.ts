import type { ToolContext, WriteResult } from "../../types";
import { buildSceneIndex } from "../../utils";
import { touch } from "../../utils/touch";
import {
  arrowsTouching,
  forgetBound,
  groupedImages,
  labelIdsOf,
  resolveTargets,
} from "./targets";
import { makeWriteHandler } from "./write-context";

/**
 * Deletes elements with their labels and every arrow attached to them. A
 * deleted frame goes alone: what was inside it stays on the board.
 */
export function deleteElements(
  ctx: ToolContext,
  args: { ids: string[] },
): WriteResult {
  const index = buildSceneIndex(ctx.elements);
  const { items, skipped } = resolveTargets(index, args.ids);

  const doomed = new Set(items.map((i) => i.rawId));
  const frames = new Set(
    items.filter((i) => i.type === "frame").map((i) => i.rawId),
  );
  for (const id of arrowsTouching(ctx.elements, doomed)) doomed.add(id);
  for (const id of labelIdsOf(ctx.elements, doomed)) doomed.add(id);
  for (const id of groupedImages(ctx.elements, doomed)) doomed.add(id);

  const elements = forgetBound(ctx.elements, doomed, (e) => {
    if (doomed.has(e.id)) return touch(e, { isDeleted: true });
    if (e.frameId && frames.has(e.frameId)) return touch(e, { frameId: null });
    return e;
  });

  const changed = new Set<string>();
  for (const id of doomed) {
    const alias = index.rawToAlias.get(id);
    if (alias) changed.add(alias);
  }
  return {
    elements,
    changedIds: [...changed],
    createdIds: [],
    summary: {
      deleted: items.map((i) => ({ id: i.alias, label: i.label })),
      skipped,
    },
  };
}

export const deleteElementsTool = makeWriteHandler(deleteElements);
