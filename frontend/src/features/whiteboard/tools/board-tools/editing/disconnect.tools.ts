import type { ToolContext, WriteResult } from "../../types";
import { buildSceneIndex, resolveElement } from "../../utils";
import { touch } from "../../utils/touch";
import { arrowsTouching, forgetBound, labelIdsOf } from "./targets";
import { makeWriteHandler } from "./write-context";

interface Ends {
  id: string;
  startBinding?: { elementId: string } | null;
  endBinding?: { elementId: string } | null;
}

/** Removes the arrows between two elements, whichever way they point, and nothing else. */
export function disconnect(
  ctx: ToolContext,
  args: { from: string; to: string },
): WriteResult {
  const index = buildSceneIndex(ctx.elements);
  const from = resolveElement(index, String(args.from ?? ""));
  const to = resolveElement(index, String(args.to ?? ""));

  const between = arrowsTouching(
    ctx.elements,
    new Set([from.rawId, to.rawId]),
    "both",
  ).filter((id) => {
    const a = ctx.elements.find((e) => e.id === id) as unknown as Ends;
    const ends = [a.startBinding?.elementId, a.endBinding?.elementId];
    return ends.includes(from.rawId) && ends.includes(to.rawId);
  });
  if (!between.length) {
    throw new Error(`No arrow between "${from.label}" and "${to.label}".`);
  }

  const doomed = new Set(between);
  for (const id of labelIdsOf(ctx.elements, doomed)) doomed.add(id);
  const elements = forgetBound(ctx.elements, doomed, (e) =>
    doomed.has(e.id) ? touch(e, { isDeleted: true }) : e,
  );

  return {
    elements,
    changedIds: between.map((id) => index.rawToAlias.get(id) as string),
    createdIds: [],
    summary: { removed: between.length, between: [from.label, to.label] },
  };
}

export const disconnectTool = makeWriteHandler(disconnect);
