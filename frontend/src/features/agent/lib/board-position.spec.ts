import { describe, expect, it } from "vitest";
import { el } from "../../whiteboard/tools/utils/fixtures";
import { elementsRect, isInView, sceneToScreen } from "./board-position";

describe("sceneToScreen", () => {
  it("applies scroll, then zoom, to a scene rectangle", () => {
    expect(
      sceneToScreen({ x: 10, y: 20, w: 100, h: 50 }, { scrollX: 5, scrollY: -10, zoom: 2, offsetLeft: 0, offsetTop: 0 }),
    ).toEqual({ left: 30, top: 20, width: 200, height: 100 });
  });

  it("adds the canvas offset", () => {
    expect(
      sceneToScreen({ x: 0, y: 0, w: 10, h: 10 }, { scrollX: 0, scrollY: 0, zoom: 1, offsetLeft: 40, offsetTop: 8 }),
    ).toEqual({ left: 40, top: 8, width: 10, height: 10 });
  });
});

describe("elementsRect", () => {
  const boxes = [
    el({ id: "a", type: "rectangle", x: 0, y: 0, width: 100, height: 50 }),
    el({ id: "b", type: "rectangle", x: 300, y: 200, width: 100, height: 100 }),
    el({ id: "gone", type: "rectangle", x: -500, y: -500, width: 10, height: 10, isDeleted: true }),
  ];

  it("is the union of the elements plus padding", () => {
    expect(elementsRect(boxes, ["a", "b"], 10)).toEqual({ x: -10, y: -10, w: 420, h: 320 });
  });

  it("ignores ids that are missing or deleted, and is null when none remain", () => {
    expect(elementsRect(boxes, ["a", "nope", "gone"], 0)).toEqual({ x: 0, y: 0, w: 100, h: 50 });
    expect(elementsRect(boxes, ["nope", "gone"])).toBeNull();
    expect(elementsRect(boxes, [])).toBeNull();
  });
});

describe("isInView", () => {
  const viewport = { width: 1000, height: 700 };
  const margin = { top: 70, bottom: 100, left: 20, right: 20 };

  it("is true for a rectangle inside the usable area", () => {
    expect(isInView({ left: 100, top: 100, width: 200, height: 100 }, viewport, margin)).toBe(true);
  });

  it("is false when it is hidden under the top toolbar or the bottom input", () => {
    expect(isInView({ left: 100, top: 20, width: 200, height: 100 }, viewport, margin)).toBe(false);
    expect(isInView({ left: 100, top: 560, width: 200, height: 100 }, viewport, margin)).toBe(false);
  });

  it("is false when it is off to the side, and true when only its far edge pokes out of a big shape", () => {
    expect(isInView({ left: 1200, top: 100, width: 100, height: 50 }, viewport, margin)).toBe(false);
    expect(isInView({ left: 100, top: 100, width: 2000, height: 100 }, viewport, margin)).toBe(true);
  });
});
