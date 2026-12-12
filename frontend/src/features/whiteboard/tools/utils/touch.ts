import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";

/** A copy of an element with changes applied and its version bumped, so Excalidraw sees it as edited. */
export function touch<T extends ExcalidrawElement>(
  element: T,
  patch: Record<string, unknown>,
): T {
  return {
    ...element,
    ...patch,
    version: element.version + 1,
    versionNonce: Math.floor(Math.random() * 2 ** 31),
    updated: Date.now(),
  };
}
