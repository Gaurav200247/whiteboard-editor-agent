import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import { resolveElement, type BoardItem, type SceneIndex } from "../../utils";

export const NOTHING_LEFT = "None of those elements are on the board any more.";

/**
 * The element a reference points at, or null when it is no longer on the board
 * (deleted since the agent looked). An ambiguous label still throws: that is a
 * mistake to fix, not a stale id.
 */
export function tryResolve(index: SceneIndex, ref: string): BoardItem | null {
  try {
    return resolveElement(index, String(ref));
  } catch (err) {
    if (err instanceof Error && err.message.startsWith("No element"))
      return null;
    throw err;
  }
}

/** The distinct elements behind a list of references, with the references that no longer match anything. */
export function resolveTargets(
  index: SceneIndex,
  refs: string[],
): { items: BoardItem[]; skipped: string[] } {
  if (!Array.isArray(refs))
    throw new Error('"ids" must be a list of element ids.');
  const items = new Map<string, BoardItem>();
  const skipped: string[] = [];
  for (const ref of refs) {
    const item = tryResolve(index, ref);
    if (item) items.set(item.rawId, item);
    else skipped.push(String(ref));
  }
  if (!items.size) throw new Error(NOTHING_LEFT);
  return { items: [...items.values()], skipped };
}

interface Linked {
  id: string;
  type: string;
  isDeleted?: boolean;
  containerId?: string | null;
  startBinding?: { elementId: string } | null;
  endBinding?: { elementId: string } | null;
}

const asLinked = (e: ExcalidrawElement) => e as unknown as Linked;

/** Raw ids of the text labels bound to any of the given containers. */
export function labelIdsOf(
  elements: readonly ExcalidrawElement[],
  containers: ReadonlySet<string>,
): string[] {
  return elements
    .map(asLinked)
    .filter(
      (e) =>
        e.type === "text" && e.containerId && containers.has(e.containerId),
    )
    .map((e) => e.id);
}

/** Live arrows whose start or end is one of the given elements. */
export function arrowsTouching(
  elements: readonly ExcalidrawElement[],
  ids: ReadonlySet<string>,
  mode: "either" | "both" = "either",
): string[] {
  return elements
    .map(asLinked)
    .filter((e) => {
      if (e.type !== "arrow" || e.isDeleted) return false;
      const start = e.startBinding ? ids.has(e.startBinding.elementId) : false;
      const end = e.endBinding ? ids.has(e.endBinding.elementId) : false;
      return mode === "both" ? start && end : start || end;
    })
    .map((e) => e.id);
}

/** Icon images grouped with any of the given elements: they belong to their card and go wherever it goes. */
export function groupedImages(
  elements: readonly ExcalidrawElement[],
  ids: ReadonlySet<string>,
): string[] {
  const groups = new Set<string>();
  for (const e of elements)
    if (ids.has(e.id)) for (const g of e.groupIds ?? []) groups.add(g);
  if (!groups.size) return [];
  return elements
    .filter(
      (e) =>
        e.type === "image" &&
        !e.isDeleted &&
        (e.groupIds ?? []).some((g) => groups.has(g)),
    )
    .map((e) => e.id);
}

/** Removes the given ids from every element's list of bound elements. */
export function forgetBound(
  elements: readonly ExcalidrawElement[],
  gone: ReadonlySet<string>,
  keep: (e: ExcalidrawElement) => ExcalidrawElement,
): ExcalidrawElement[] {
  return elements.map((e) => {
    const bound = e.boundElements;
    if (!bound?.some((b) => gone.has(b.id))) return keep(e);
    return keep({ ...e, boundElements: bound.filter((b) => !gone.has(b.id)) });
  });
}
