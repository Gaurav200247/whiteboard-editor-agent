import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";

export interface PixelRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The part of Excalidraw's view state that decides where scene coordinates land on screen. */
export interface ViewState {
  scrollX: number;
  scrollY: number;
  zoom: number;
  offsetLeft: number;
  offsetTop: number;
}

/** A scene rectangle as it appears on screen: Excalidraw scrolls first, then zooms. */
export function sceneToScreen(
  rect: PixelRect,
  view: ViewState,
): { left: number; top: number; width: number; height: number } {
  return {
    left: (rect.x + view.scrollX) * view.zoom + view.offsetLeft,
    top: (rect.y + view.scrollY) * view.zoom + view.offsetTop,
    width: rect.w * view.zoom,
    height: rect.h * view.zoom,
  };
}

/** The box around the named live elements, padded; null when none of them is on the board. */
export function elementsRect(
  elements: readonly ExcalidrawElement[],
  rawIds: readonly string[],
  pad = 12,
): PixelRect | null {
  const wanted = new Set(rawIds);
  const found = elements.filter((e) => wanted.has(e.id) && !e.isDeleted);
  if (!found.length) return null;
  const minX = Math.min(...found.map((e) => e.x));
  const minY = Math.min(...found.map((e) => e.y));
  const maxX = Math.max(...found.map((e) => e.x + e.width));
  const maxY = Math.max(...found.map((e) => e.y + e.height));
  return { x: minX - pad, y: minY - pad, w: maxX - minX + pad * 2, h: maxY - minY + pad * 2 };
}

const SHOWN_HEIGHT = 120;

/**
 * Whether a target's top-left part is on screen and not hidden under the
 * toolbar or the floating input. Big shapes only need their top-left corner
 * in view.
 */
export function isInView(
  rect: { left: number; top: number; width: number; height: number },
  viewport: { width: number; height: number },
  margin: { top: number; bottom: number; left: number; right: number },
): boolean {
  return (
    rect.top >= margin.top &&
    rect.top + Math.min(rect.height, SHOWN_HEIGHT) <= viewport.height - margin.bottom &&
    rect.left >= margin.left &&
    rect.left < viewport.width - margin.right
  );
}
