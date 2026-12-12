import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";

/**
 * A cheap fingerprint of the scene, so view-only changes (pan, zoom, selection)
 * do not count as unsaved edits. Every edit bumps an element's version, deleting
 * and restoring included, so the sum of versions moves on each one. Deleted
 * elements must stay in `elements`: an Undo that restores one is an edit too.
 */
export function sceneSignature(elements: readonly ExcalidrawElement[]): number {
  return elements.reduce((sum, e) => sum + e.version, elements.length);
}
