import { describe, expect, it } from "vitest";
import { rectsOverlap } from "./bounds";
import { connectRects, layoutGraph, nodeSize, routePoints } from "./elk-layout";

const node = (id: string, label = id, shape = "rectangle") => ({ id, label, shape });

describe("layoutGraph", () => {
  it("places every node without overlaps, even with a cycle", async () => {
    const nodes = ["a", "b", "c", "d", "e"].map((id) => node(id));
    const edges = [
      { from: "a", to: "b" },
      { from: "b", to: "c" },
      { from: "c", to: "a" },
      { from: "c", to: "d" },
    ];
    const { positions, size } = await layoutGraph(nodes, edges, "right");
    const rects = nodes.map((n) => positions[n.id]);
    expect(rects.every(Boolean)).toBe(true);
    for (let i = 0; i < rects.length; i++) {
      for (let j = i + 1; j < rects.length; j++) {
        expect(rectsOverlap(rects[i], rects[j])).toBe(false);
      }
    }
    expect(size.w).toBeGreaterThan(0);
    expect(size.h).toBeGreaterThan(0);
  });

  it("flows left to right for right and top to bottom for down", async () => {
    const nodes = [node("a"), node("b")];
    const edges = [{ from: "a", to: "b" }];
    const right = (await layoutGraph(nodes, edges, "right")).positions;
    expect(right.b.x).toBeGreaterThan(right.a.x);
    const down = (await layoutGraph(nodes, edges, "down")).positions;
    expect(down.b.y).toBeGreaterThan(down.a.y);
  });

  it("ignores edges that point outside the diagram, such as to an existing element", async () => {
    const out = await layoutGraph([node("a")], [{ from: "a", to: "el_12345678" }], "right");
    expect(out.positions.a).toBeDefined();
  });

  it("lays out a single node", async () => {
    const out = await layoutGraph([node("only")], [], "down");
    expect(out.positions.only).toMatchObject({ w: nodeSize(node("only")).w });
  });
});

describe("nodeSize", () => {
  it("grows with the label and is square-ish for stickies", () => {
    expect(nodeSize(node("a", "Hi")).w).toBeGreaterThanOrEqual(140);
    expect(nodeSize(node("a", "A much longer label for a box")).w).toBeGreaterThan(
      nodeSize(node("a", "Hi")).w,
    );
    expect(nodeSize(node("s", "idea", "sticky"))).toEqual({ w: 120, h: 120 });
  });
});

describe("routePoints", () => {
  const consecutiveAxisAligned = (pts: Array<{ x: number; y: number }>) =>
    pts.slice(1).every((p, i) => p.x === pts[i].x || p.y === pts[i].y);

  it("is a straight line when the boxes line up", () => {
    const a = { x: 0, y: 0, w: 100, h: 60 };
    const b = { x: 0, y: 200, w: 100, h: 60 };
    expect(routePoints(a, b)).toEqual([
      { x: 50, y: 60 },
      { x: 50, y: 200 },
    ]);
  });

  it("steps sideways halfway when boxes are stacked but off-centre, using only horizontal and vertical segments", () => {
    const a = { x: 0, y: 0, w: 100, h: 60 };
    const b = { x: 40, y: 200, w: 200, h: 60 };
    const pts = routePoints(a, b);
    expect(pts).toHaveLength(4);
    expect(pts[0]).toEqual({ x: 50, y: 60 });
    expect(pts[3]).toEqual({ x: 140, y: 200 });
    expect(consecutiveAxisAligned(pts)).toBe(true);
  });

  it("does the same side by side, leaving the facing sides", () => {
    const a = { x: 0, y: 0, w: 100, h: 60 };
    const b = { x: 300, y: 80, w: 100, h: 60 };
    const pts = routePoints(a, b);
    expect(pts[0]).toEqual({ x: 100, y: 30 });
    expect(pts.at(-1)).toEqual({ x: 300, y: 110 });
    expect(consecutiveAxisAligned(pts)).toBe(true);
  });
});

describe("connectRects", () => {
  it("joins facing sides: right-to-left for side by side, bottom-to-top when stacked", () => {
    const left = { x: 0, y: 0, w: 100, h: 60 };
    const right = { x: 300, y: 0, w: 100, h: 60 };
    expect(connectRects(left, right)).toEqual({ start: { x: 100, y: 30 }, end: { x: 300, y: 30 } });
    const below = { x: 0, y: 200, w: 100, h: 60 };
    expect(connectRects(left, below)).toEqual({ start: { x: 50, y: 60 }, end: { x: 50, y: 200 } });
  });
});
