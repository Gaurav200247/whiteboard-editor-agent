import type { ToolContext } from "../../types";
import { buildSceneIndex, resolveElement } from "../../utils";
import { makeReadHandler } from "../read-context";

export interface ConnectionsResult {
  element: { id: string; label: string };
  /** Arrows leaving the element. `arrow` reads "this element → the other one". */
  outgoing: Array<{
    arrowId: string;
    to: string | null;
    toLabel: string | null;
    label: string;
    arrow: string;
  }>;
  /** Arrows arriving at the element. `arrow` reads "the other one → this element". */
  incoming: Array<{
    arrowId: string;
    from: string | null;
    fromLabel: string | null;
    label: string;
    arrow: string;
  }>;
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
  const name = target.label || target.type;

  return {
    element: { id: target.alias, label: target.label },
    outgoing: index.arrows
      .filter((a) => a.from === target.alias)
      .map((a) => {
        const toLabel = labelOf(a.to);
        return {
          arrowId: a.alias,
          to: a.to,
          toLabel,
          label: a.label,
          arrow: `${name} → ${toLabel ?? "(nothing)"}`,
        };
      }),
    incoming: index.arrows
      .filter((a) => a.to === target.alias)
      .map((a) => {
        const fromLabel = labelOf(a.from);
        return {
          arrowId: a.alias,
          from: a.from,
          fromLabel,
          label: a.label,
          arrow: `${fromLabel ?? "(nothing)"} → ${name}`,
        };
      }),
  };
}

export const getConnectionsTool = makeReadHandler(getConnections);
