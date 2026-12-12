import { describe, expect, it, vi } from "vitest";
import { el } from "../tools/utils/fixtures";
import { FIT, fitToElements } from "./fit-view";

const board = () => [
  el({ id: "a", type: "rectangle", x: 0, y: 0, width: 100, height: 60 }),
  el({ id: "b", type: "rectangle", x: 400, y: 300, width: 100, height: 60 }),
  el({ id: "gone", type: "rectangle", x: 9000, y: 9000, isDeleted: true }),
];

const fakeApi = (elements = board()) => {
  const scrollToContent = vi.fn();
  return { api: { getSceneElements: () => elements.filter((e) => !e.isDeleted), scrollToContent }, scrollToContent };
};

describe("fitToElements", () => {
  it("fits the named elements into the window, and never zooms in past 100%", () => {
    const { api, scrollToContent } = fakeApi();
    expect(fitToElements(api as never, ["a", "b"])).toBe(true);
    const [targets, opts] = scrollToContent.mock.calls[0] as [Array<{ id: string }>, Record<string, unknown>];
    expect(targets.map((t) => t.id)).toEqual(["a", "b"]);
    expect(opts).toMatchObject({ fitToViewport: true, maxZoom: 1 });
    expect(opts.viewportZoomFactor).toBeLessThanOrEqual(1);
  });

  it("keeps clear of the toolbar at the top and the floating input at the bottom", () => {
    const { api, scrollToContent } = fakeApi();
    fitToElements(api as never, ["a"]);
    const opts = scrollToContent.mock.calls[0][1] as { canvasOffsets: { top: number; bottom: number } };
    expect(opts.canvasOffsets.top).toBe(FIT.canvasOffsets.top);
    expect(opts.canvasOffsets.bottom).toBe(FIT.canvasOffsets.bottom);
    expect(FIT.canvasOffsets.top).toBeGreaterThan(40);
    expect(FIT.canvasOffsets.bottom).toBeGreaterThan(60);
  });

  it("does nothing, and says so, when none of the elements are on the board", () => {
    const { api, scrollToContent } = fakeApi();
    expect(fitToElements(api as never, ["nope", "gone"])).toBe(false);
    expect(scrollToContent).not.toHaveBeenCalled();
  });

  it("can animate the move, or jump straight there", () => {
    const { api, scrollToContent } = fakeApi();
    fitToElements(api as never, ["a"], { animate: true });
    expect(scrollToContent.mock.calls[0][1]).toMatchObject({ animate: true });
    fitToElements(api as never, ["a"]);
    expect(scrollToContent.mock.calls[1][1]).toMatchObject({ animate: false });
  });
});
