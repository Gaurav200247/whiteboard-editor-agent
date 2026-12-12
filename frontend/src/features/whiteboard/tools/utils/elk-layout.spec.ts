import { describe, expect, it } from "vitest";
import { rectsOverlap } from "./bounds";
import {
  connectRects,
  layoutGraph,
  nodeSize,
  orthogonalize,
  routePoints,
  runLayout,
  shouldWrap,
} from "./elk-layout";

const node = (id: string, label = id, shape = "rectangle") => ({
  id,
  label,
  shape,
});

describe("orthogonalize", () => {
  const axisAligned = (route: Array<{ x: number; y: number }>) =>
    route
      .slice(1)
      .every(
        (p, i) =>
          Math.abs(p.x - route[i].x) < 1 || Math.abs(p.y - route[i].y) < 1,
      );

  it("turns a slanted line into a step, keeping both ends where they were", () => {
    const route = orthogonalize([
      { x: 677, y: 663 },
      { x: 720, y: 798 },
    ]);
    expect(route[0]).toEqual({ x: 677, y: 663 });
    expect(route.at(-1)).toEqual({ x: 720, y: 798 });
    expect(axisAligned(route)).toBe(true);
    expect(route.length).toBeGreaterThan(2);
  });

  it("leaves a vertical step going down, and a sideways one going across", () => {
    const down = orthogonalize([
      { x: 0, y: 0 },
      { x: 40, y: 200 },
    ]);
    expect(down[1].x).toBe(0);
    const across = orthogonalize([
      { x: 0, y: 0 },
      { x: 200, y: 40 },
    ]);
    expect(across[1].y).toBe(0);
  });

  it("fixes a slanted segment in the middle of a longer route", () => {
    const route = orthogonalize([
      { x: 0, y: 0 },
      { x: 0, y: 50 },
      { x: 30, y: 120 },
      { x: 30, y: 200 },
    ]);
    expect(axisAligned(route)).toBe(true);
    expect(route.at(-1)).toEqual({ x: 30, y: 200 });
  });

  it("returns an already square route unchanged, and drops repeated points", () => {
    const square = [
      { x: 0, y: 0 },
      { x: 0, y: 50 },
      { x: 80, y: 50 },
      { x: 80, y: 120 },
    ];
    expect(orthogonalize(square)).toEqual(square);
    expect(
      orthogonalize([
        { x: 0, y: 0 },
        { x: 0, y: 0 },
        { x: 0, y: 60 },
      ]),
    ).toEqual([
      { x: 0, y: 0 },
      { x: 0, y: 60 },
    ]);
  });
});

describe("arrows that meet at one node", () => {
  it("end well apart on the node's face, so labels and arrowheads do not collide", async () => {
    const nodes = ["a", "b", "c", "t"].map((id) => node(id));
    const edges = [
      { from: "a", to: "t" },
      { from: "b", to: "t" },
      { from: "c", to: "t" },
    ];
    const { routes } = await runLayout(nodes, edges, "right", false);
    const ends = [0, 1, 2]
      .map((i) => routes[i].at(-1)!.y)
      .sort((x, y) => x - y);
    expect(ends[1] - ends[0]).toBeGreaterThanOrEqual(30);
    expect(ends[2] - ends[1]).toBeGreaterThanOrEqual(30);
  });
});

describe("shouldWrap", () => {
  const ids = (n: number) =>
    Array.from({ length: n }, (_, i) => ({
      id: `n${i}`,
      label: `n${i}`,
      shape: "rectangle",
    }));
  const chain = (n: number) =>
    Array.from({ length: n - 1 }, (_, i) => ({
      from: `n${i}`,
      to: `n${i + 1}`,
    }));

  it("wraps a long chain into rows", () => {
    expect(shouldWrap(ids(10), chain(10))).toBe(true);
  });

  it("never wraps a short diagram", () => {
    expect(shouldWrap(ids(6), chain(6))).toBe(false);
  });

  it("does not wrap a diagram with a decision or a merge, since wrapped branches loop around the outside", () => {
    const branching = [...chain(8), { from: "n2", to: "n6" }];
    expect(shouldWrap(ids(8), branching)).toBe(false);
    const merging = [...chain(8), { from: "n0", to: "n5" }];
    expect(shouldWrap(ids(8), merging)).toBe(false);
  });
});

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
    const out = await layoutGraph(
      [node("a")],
      [{ from: "a", to: "el_12345678" }],
      "right",
    );
    expect(out.positions.a).toBeDefined();
  });

  describe("edge routes", () => {
    const ids = ["a", "b", "c", "d", "e", "f", "g", "h"];
    const nodes = ids.map((id) => node(id, `Service ${id.toUpperCase()}`));
    const edges = [
      ["a", "b"],
      ["a", "c"],
      ["b", "d"],
      ["c", "d"],
      ["d", "e"],
      ["d", "f"],
      ["e", "g"],
      ["f", "g"],
      ["a", "g"],
      ["b", "g"],
      ["c", "h"],
      ["h", "g"],
    ].map(([from, to]) => ({ from, to }));

    const inside = (
      p: { x: number; y: number },
      r: { x: number; y: number; w: number; h: number },
      slack: number,
    ) =>
      p.x > r.x - slack &&
      p.x < r.x + r.w + slack &&
      p.y > r.y - slack &&
      p.y < r.y + r.h + slack;
    const touches = (
      p: { x: number; y: number },
      r: { x: number; y: number; w: number; h: number },
    ) =>
      p.x >= r.x - 1 &&
      p.x <= r.x + r.w + 1 &&
      p.y >= r.y - 1 &&
      p.y <= r.y + r.h + 1;

    it("gives every edge between nodes an orthogonal route that starts and ends on its two boxes", async () => {
      const { positions, routes } = await layoutGraph(nodes, edges, "right");
      edges.forEach((e, i) => {
        const route = routes[i];
        expect(route, `edge ${i}`).toBeDefined();
        expect(touches(route[0], positions[e.from])).toBe(true);
        expect(touches(route[route.length - 1], positions[e.to])).toBe(true);
        for (let k = 1; k < route.length; k++) {
          expect(
            route[k].x === route[k - 1].x || route[k].y === route[k - 1].y,
          ).toBe(true);
        }
      });
    });

    it("never runs a route through a box it is not joined to", async () => {
      for (const direction of ["right", "down"] as const) {
        const { positions, routes } = await layoutGraph(
          nodes,
          edges,
          direction,
        );
        edges.forEach((e, i) => {
          for (const id of ids.filter((n) => n !== e.from && n !== e.to)) {
            const r = positions[id];
            const route = routes[i];
            for (let k = 1; k < route.length; k++) {
              // Sample along the segment: it must stay out of the other box's interior.
              for (let t = 0; t <= 1; t += 0.05) {
                const p = {
                  x: route[k - 1].x + (route[k].x - route[k - 1].x) * t,
                  y: route[k - 1].y + (route[k].y - route[k - 1].y) * t,
                };
                expect(
                  inside(p, r, -2),
                  `${direction} edge ${e.from}->${e.to} through ${id}`,
                ).toBe(false);
              }
            }
          }
        });
      }
    });

    it("leaves out routes for edges that point outside the diagram", async () => {
      const out = await layoutGraph(
        [node("a"), node("b")],
        [
          { from: "a", to: "el_12345678" },
          { from: "a", to: "b" },
        ],
        "right",
      );
      expect(out.routes[0]).toBeUndefined();
      expect(out.routes[1]).toBeDefined();
    });
  });

  it("wraps a long chain into rows instead of one endless strip", async () => {
    const chain = Array.from({ length: 14 }, (_, i) =>
      node(`n${i}`, `Step number ${i}`),
    );
    const links = chain
      .slice(1)
      .map((n, i) => ({ from: chain[i].id, to: n.id }));
    for (const direction of ["right", "down"] as const) {
      const { size } = await layoutGraph(chain, links, direction);
      const ratio = size.w / size.h;
      expect(
        ratio,
        `${direction}: ${Math.round(size.w)}x${Math.round(size.h)}`,
      ).toBeLessThan(3.5);
      expect(
        ratio,
        `${direction}: ${Math.round(size.w)}x${Math.round(size.h)}`,
      ).toBeGreaterThan(1 / 3.5);
    }
  });

  describe("dense graphs", () => {
    const dense = Array.from({ length: 14 }, (_, i) =>
      node(`n${i}`, `Service ${i}`),
    );
    const links = [
      ...dense.slice(1).map((n, i) => ({ from: dense[i].id, to: n.id })),
      ...dense.slice(2).map((n, i) => ({ from: dense[i].id, to: n.id })),
      ...dense.slice(4).map((n, i) => ({ from: dense[i].id, to: n.id })),
      { from: "n0", to: "n13" },
      { from: "n1", to: "n12" },
    ];
    const averageRoute = (
      routes: Record<number, Array<{ x: number; y: number }>>,
    ) => {
      const lengths = Object.values(routes).map((r) =>
        r
          .slice(1)
          .reduce(
            (sum, p, k) =>
              sum + Math.abs(p.x - r[k].x) + Math.abs(p.y - r[k].y),
            0,
          ),
      );
      return lengths.reduce((a, b) => a + b, 0) / lengths.length;
    };
    const fromScreenShape = (size: { w: number; h: number }) =>
      Math.abs(Math.log(size.w / size.h / 1.6));

    it("is not wrapped, so edges stay short instead of looping around the outside", async () => {
      const { size, routes } = await layoutGraph(dense, links, "right");
      expect(Object.keys(routes)).toHaveLength(links.length);
      expect(averageRoute(routes) / (size.w + size.h)).toBeLessThan(0.3);
    });

    it("uses whichever orientation is closer to a screen shape", async () => {
      const chosen = await layoutGraph(dense, links, "right");
      const right = await runLayout(dense, links, "right", false);
      const down = await runLayout(dense, links, "down", false);
      const best = Math.min(
        fromScreenShape(right.size),
        fromScreenShape(down.size),
      );
      expect(fromScreenShape(chosen.size)).toBeCloseTo(best, 5);
    });
  });

  it("lays out a single node", async () => {
    const out = await layoutGraph([node("only")], [], "down");
    expect(out.positions.only).toMatchObject({ w: nodeSize(node("only")).w });
  });
});

describe("nodeSize", () => {
  it("grows with the label and is square-ish for stickies", () => {
    expect(nodeSize(node("a", "Hi")).w).toBeGreaterThanOrEqual(140);
    expect(
      nodeSize(node("a", "A much longer label for a box")).w,
    ).toBeGreaterThan(nodeSize(node("a", "Hi")).w);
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

describe("nodeSize for multi-line labels", () => {
  it("sizes a class box by its longest line and its number of lines", () => {
    const klass = nodeSize({
      label: "Order\n---\n+ id: int\n+ total(): Money\n+ cancel()",
      shape: "rectangle",
    });
    const oneLine = nodeSize({ label: "Order", shape: "rectangle" });
    expect(klass.h).toBeGreaterThan(oneLine.h + 60);
    expect(klass.w).toBeLessThan(260);
  });
});

describe("connectRects", () => {
  it("joins facing sides: right-to-left for side by side, bottom-to-top when stacked", () => {
    const left = { x: 0, y: 0, w: 100, h: 60 };
    const right = { x: 300, y: 0, w: 100, h: 60 };
    expect(connectRects(left, right)).toEqual({
      start: { x: 100, y: 30 },
      end: { x: 300, y: 30 },
    });
    const below = { x: 0, y: 200, w: 100, h: 60 };
    expect(connectRects(left, below)).toEqual({
      start: { x: 50, y: 60 },
      end: { x: 50, y: 200 },
    });
  });
});
