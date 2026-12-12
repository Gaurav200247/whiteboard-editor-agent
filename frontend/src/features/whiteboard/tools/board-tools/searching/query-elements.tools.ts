import type { ToolContext } from "../../types";
import {
  NAMED_COLORS,
  buildSceneIndex,
  normalizeText,
  resolveElement,
  type BoardItem,
} from "../../utils";
import {
  makeReadHandler,
  neighbours,
  summarize,
  type ElementSummary,
} from "../read-context";

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;
const MAX_SUGGESTIONS = 5;

export interface QueryArgs {
  type?: string;
  text?: string | string[];
  match?: "contains" | "equals";
  color?: string;
  inFrame?: string;
  connectedTo?: string;
  limit?: number;
}

export interface QueryResult {
  total: number;
  elements: ElementSummary[];
  /** Labels that share a word with the search, when an exact search found nothing. */
  suggestions?: string[];
}

function textMatcher(args: QueryArgs): ((label: string) => boolean) | null {
  if (args.text === undefined) return null;
  const wanted = (Array.isArray(args.text) ? args.text : [args.text])
    .map(normalizeText)
    .filter(Boolean);
  if (!wanted.length) return null;
  const equals = args.match === "equals";
  return (label) => {
    const have = normalizeText(label);
    if (!have) return false;
    return wanted.some((w) => (equals ? have === w : have.includes(w)));
  };
}

function suggestionsFor(items: BoardItem[], args: QueryArgs): string[] {
  const words = (Array.isArray(args.text) ? args.text : [args.text ?? ""])
    .flatMap((t) => normalizeText(t).split(" "))
    .filter((w) => w.length >= 3);
  const labels = items
    .filter(
      (i) => i.label && words.some((w) => normalizeText(i.label).includes(w)),
    )
    .map((i) => i.label);
  return [...new Set(labels)].slice(0, MAX_SUGGESTIONS);
}

/** Elements filtered by type, label text, colour, frame or what they are connected to. */
export function queryElements(ctx: ToolContext, args: QueryArgs): QueryResult {
  const index = buildSceneIndex(ctx.elements);
  const matchText = textMatcher(args);
  const wantColor = args.color
    ? (NAMED_COLORS[args.color.toLowerCase()] ?? args.color.toLowerCase())
    : null;

  let frameName: string | null = null;
  if (args.inFrame) {
    const asId = index.byAlias.get(args.inFrame);
    frameName = normalizeText(asId ? asId.label : args.inFrame);
  }
  const linked = args.connectedTo
    ? new Set(neighbours(index, resolveElement(index, args.connectedTo)))
    : null;

  // Arrows are connectors, not things to look up, unless the question is about arrows.
  const pool = index.items.filter((i) =>
    args.type === "arrow"
      ? i.type === "arrow"
      : i.type !== "arrow" && i.type !== "line",
  );
  const found = pool.filter((i) => {
    if (args.type && args.type !== "arrow" && i.type !== args.type)
      return false;
    if (matchText && !matchText(i.label)) return false;
    if (wantColor && i.color.toLowerCase() !== wantColor) return false;
    if (frameName !== null) {
      const f = i.frame ? normalizeText(i.frame) : "";
      if (!f || (f !== frameName && !f.includes(frameName))) return false;
    }
    if (linked && !linked.has(i.alias)) return false;
    return true;
  });

  const limit = Math.min(
    Math.max(Math.floor(args.limit ?? DEFAULT_LIMIT), 1),
    MAX_LIMIT,
  );
  return {
    total: found.length,
    elements: found.slice(0, limit).map(summarize),
    ...(found.length === 0 && args.text !== undefined
      ? { suggestions: suggestionsFor(pool, args) }
      : {}),
  };
}

export const queryElementsTool = makeReadHandler(queryElements);
