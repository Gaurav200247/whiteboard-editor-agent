import { describe, expect, it } from "vitest";
import { el } from "./fixtures";
import {
  findEmptySpot,
  findSpotBelow,
  sceneBounds,
  rectsOverlap,
} from "./bounds";
import { normalizeText } from "./normalize-text";
import { colorName } from "./palette";

describe("sceneBounds", () => {
  it("is null for an empty or all-deleted scene", () => {
    expect(sceneBounds([])).toBeNull();
    expect(
      sceneBounds([el({ id: "a", type: "rectangle", isDeleted: true })]),
    ).toBeNull();
  });

  it("covers every live element", () => {
    const b = sceneBounds([
      el({ id: "a", type: "rectangle", x: 10, y: 20, width: 100, height: 50 }),
      el({ id: "b", type: "rectangle", x: 300, y: -40, width: 50, height: 50 }),
    ]);
    expect(b).toEqual({ x: 10, y: -40, w: 340, h: 110 });
  });
});

describe("findSpotBelow", () => {
  const target = el({
    id: "t",
    type: "rectangle",
    x: 200,
    y: 100,
    width: 100,
    height: 60,
  });

  it("centres the spot under the element, a little way down", () => {
    const spot = findSpotBelow(
      [target],
      { w: 80, h: 80 },
      { x: 200, y: 100, w: 100, h: 60 },
    );
    expect(spot.x).toBe(210);
    expect(spot.y).toBeGreaterThan(160);
    expect(spot.y).toBeLessThan(220);
  });

  it("moves further down to clear a frame around the element, staying under it", () => {
    const frame = el({
      id: "f",
      type: "frame",
      x: 150,
      y: 60,
      width: 200,
      height: 200,
    });
    const spot = findSpotBelow(
      [frame, target],
      { w: 80, h: 80 },
      { x: 200, y: 100, w: 100, h: 60 },
    );
    expect(spot.x).toBe(210);
    expect(spot.y).toBeGreaterThanOrEqual(260);
  });

  it("ignores arrows, which cross everything", () => {
    const arrow = el({
      id: "a",
      type: "arrow",
      x: 200,
      y: 170,
      width: 100,
      height: 40,
    });
    const spot = findSpotBelow(
      [target, arrow],
      { w: 80, h: 80 },
      { x: 200, y: 100, w: 100, h: 60 },
    );
    expect(spot.y).toBeLessThan(220);
  });
});

describe("findEmptySpot", () => {
  it("starts at the origin on an empty board", () => {
    expect(findEmptySpot([], { w: 100, h: 100 })).toEqual({ x: 0, y: 0 });
  });

  it("goes to the right of everything when nothing is named", () => {
    const spot = findEmptySpot(
      [el({ id: "a", type: "rectangle", x: 0, y: 0, width: 200, height: 100 })],
      {
        w: 100,
        h: 100,
      },
    );
    expect(spot.x).toBeGreaterThanOrEqual(200 + 100);
    expect(spot.y).toBe(0);
  });

  it("does not land inside an existing frame, even beside an element that is in it", () => {
    const board = [
      el({
        id: "frame",
        type: "frame",
        name: "Group",
        x: 0,
        y: 0,
        width: 900,
        height: 700,
      }),
      el({
        id: "box",
        type: "rectangle",
        x: 100,
        y: 100,
        width: 100,
        height: 60,
        frameId: "frame",
      }),
    ];
    const size = { w: 300, h: 200 };
    const spot = findEmptySpot(board, size, { x: 100, y: 100, w: 100, h: 60 });
    expect(
      rectsOverlap({ ...spot, ...size }, { x: 0, y: 0, w: 900, h: 700 }),
    ).toBe(false);
  });

  it("never overlaps an existing element, even beside one in a crowded area", () => {
    const grid = Array.from({ length: 25 }, (_, i) =>
      el({
        id: `g${i}`,
        type: "rectangle",
        x: (i % 5) * 220,
        y: Math.floor(i / 5) * 140,
        width: 200,
        height: 120,
      }),
    );
    const near = { x: 440, y: 280, w: 200, h: 120 };
    const size = { w: 300, h: 200 };
    const spot = findEmptySpot(grid, size, near);
    const rect = { x: spot.x, y: spot.y, w: size.w, h: size.h };
    for (const g of grid) {
      expect(
        rectsOverlap(rect, { x: g.x, y: g.y, w: g.width, h: g.height }),
      ).toBe(false);
    }
  });
});

describe("normalizeText", () => {
  it("lowercases, treats dashes and underscores as spaces and collapses whitespace", () => {
    expect(normalizeText("  Orders—DB_primary  ")).toBe("orders db primary");
    expect(normalizeText("Beijing-Shanghai")).toBe("beijing shanghai");
  });
});

describe("colorName", () => {
  it("names palette colours and passes other values through", () => {
    expect(colorName("#2f9e44")).toBe("green");
    expect(colorName("#ffec99")).toBe("yellow");
    expect(colorName("transparent")).toBe("transparent");
    expect(colorName("#123456")).toBe("#123456");
  });
});
