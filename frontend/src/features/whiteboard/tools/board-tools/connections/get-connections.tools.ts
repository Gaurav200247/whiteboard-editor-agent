import type { ToolContext } from "../../types";
import { buildSceneIndex, resolveElement } from "../../utils";
import { makeReadHandler } from "../read-context";

export interface ConnectionsResult {
  element: { id: string; label: string };
  outgoing: Array<{ arrowId: string; to: string | null; toLabel: string | null; label: string }>;
  incoming: Array<{ arrowId: string; from: string | null; fromLabel: string | null; label: string }>;
}

/** The arrows going out of and into one element, with the element at the other end. */
export function getConnections(
  ctx: ToolContext,
  args: { element: string },
): ConnectionsResult {
  const index = buildSceneIndex(ctx.elements);
  const target = resolveElement(index, String(args.element ?? ""));
  const labelOf = (alias: string | null) =>
    alias ? (index.byAlias.get(alias)?.label ?? null) : null;

  return {
    element: { id: target.alias, label: target.label },
    outgoing: index.arrows
      .filter((a) => a.from === target.alias)
      .map((a) => ({ arrowId: a.alias, to: a.to, toLabel: labelOf(a.to), label: a.label })),
    incoming: index.arrows
      .filter((a) => a.to === target.alias)
      .map((a) => ({ arrowId: a.alias, from: a.from, fromLabel: labelOf(a.from), label: a.label })),
  };
}

export const getConnectionsTool = makeReadHandler(getConnections);
