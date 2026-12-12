import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

/**
 * How the view is fitted to a design. The zoom is capped at 100%: fitting a
 * tiny target (one icon) with no cap would zoom in to the maximum. The offsets
 * keep the fit clear of the toolbar at the top and the floating input below.
 */
export const FIT = {
  viewportZoomFactor: 0.92,
  maxZoom: 1,
  minZoom: 0.1,
  duration: 500,
  canvasOffsets: { top: 72, right: 12, bottom: 96, left: 12 },
} as const;

/** Brings the named elements fully into view, zooming out if they are bigger than the window but never in past 100%. */
export function fitToElements(
  api: Pick<ExcalidrawImperativeAPI, "getSceneElements" | "scrollToContent">,
  ids: readonly string[],
  opts: { animate?: boolean } = {},
): boolean {
  const wanted = new Set(ids);
  const targets = api.getSceneElements().filter((e) => wanted.has(e.id));
  if (!targets.length) return false;
  api.scrollToContent(targets, {
    fitToViewport: true,
    viewportZoomFactor: FIT.viewportZoomFactor,
    maxZoom: FIT.maxZoom,
    minZoom: FIT.minZoom,
    canvasOffsets: { ...FIT.canvasOffsets },
    animate: !!opts.animate,
    duration: FIT.duration,
  });
  return true;
}
