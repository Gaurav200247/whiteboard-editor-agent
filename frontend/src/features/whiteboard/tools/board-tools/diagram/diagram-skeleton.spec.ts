import { FONT_CLEAN } from "../../utils/diagram-style";
import { describe, expect, it } from "vitest";
import { checkoutBoard, el, labelled } from "../../utils/fixtures";
import { buildSceneIndex, toAlias } from "../../utils";
import { rectsOverlap, sceneBounds } from "../../utils/bounds";
import {
  FRAME_MARGIN,
  FRAME_PADDING,
  attachExistingBindings,
  buildDiagramSkeleton,
  chooseOrigin,
  frameAround,
} from "./diagram-skeleton";

const layout = {
  positions: {
    a: { x: 0, y: 0, w: 140, h: 70 },
    b: { x: 300, y: 0, w: 140, h: 70 },
  },
  size: { w: 440, h: 70 },
  routes: {} as Record<number, Array<{ x: number; y: number }>>,
};
const nodes = [
  { id: "a", label: "A", shape: "rectangle" },
  { id: "b", label: "B", shape: "diamond" },
];
const scene = buildSceneIndex(checkoutBoard());
let counter = 0;
const newId = (nodeId: string) => `new-${nodeId}-${++counter}`;
const build = (
  edges: Array<{ from: string; to: string; label?: string }>,
  extra = {},
) =>
  buildDiagramSkeleton({
    layout,
    nodes,
    edges,
    origin: { x: 1000, y: 200 },
    existing: scene,
    runId: "run-1",
    newId,
    ...extra,
  });

describe("the space reserved for a frame", () => {
  it("matches the margin the frame really has, so blocks placed one after another line up", () => {
    expect(FRAME_PADDING).toEqual({
      x: FRAME_MARGIN,
      top: FRAME_MARGIN,
      bottom: FRAME_MARGIN,
    });
  });
});

describe("frameAround", () => {
  const made = () =>
    frameAround({
      name: "Screen",
      children: ["a", "b"],
      origin: { x: 100, y: 200 },
      size: { w: 300, h: 400 },
      tag: { agentRunId: "run-1" },
      newId: (n) => `id-${n}`,
    }) as unknown as Array<
      Record<string, unknown> & {
        x: number;
        y: number;
        width: number;
        height: number;
      }
    >;

  it("leaves an even margin on every side of the content", () => {
    const [, frame] = made();
    expect(frame.x).toBe(100 - FRAME_MARGIN);
    expect(frame.y).toBe(200 - FRAME_MARGIN);
    expect(frame.width).toBe(300 + FRAME_MARGIN * 2);
    expect(frame.height).toBe(400 + FRAME_MARGIN * 2);
  });

  it("adds an invisible child that spreads the children out to the margin, since Excalidraw pins a frame to its children's bounds minus 10", () => {
    const [pad, frame] = made();
    expect(pad).toMatchObject({
      type: "rectangle",
      backgroundColor: "transparent",
      strokeColor: "transparent",
    });
    expect(pad.x).toBe(frame.x + 10);
    expect(pad.y).toBe(frame.y + 10);
    expect(pad.width).toBe(frame.width - 20);
    expect(pad.height).toBe(frame.height - 20);
    expect(frame.children).toEqual(["a", "b", pad.id]);
    expect(pad.customData).toEqual({ agentRunId: "run-1", kind: "decor" });
  });
});

describe("label text", () => {
  it("uses the ink of the node's colour, not its outline, and the label size", () => {
    const { skeleton } = build([{ from: "a", to: "b", label: "go" }]);
    const labelled = (
      skeleton as unknown as Array<Record<string, unknown>>
    ).filter((s) => (s.label as { text?: string } | undefined)?.text);
    const a = labelled.find(
      (s) => (s.label as { text: string }).text === "A",
    ) as Record<string, unknown>;
    const label = a.label as { strokeColor: string; fontSize: number };
    expect(label.strokeColor).not.toBe(a.strokeColor);
    expect(label.fontSize).toBe(18);
    const edge = labelled.find(
      (s) => (s.label as { text: string }).text === "go",
    ) as Record<string, unknown>;
    expect((edge.label as { fontSize: number }).fontSize).toBe(14);
  });
});

describe("buildDiagramSkeleton", () => {
  it("offsets the layout by the origin and tags everything with the run id", () => {
    const { skeleton } = build([{ from: "a", to: "b", label: "yes" }]);
    const shapes = skeleton.filter(
      (s) => s.type === "rectangle" || s.type === "diamond",
    );
    expect(shapes).toHaveLength(2);
    expect(shapes[0]).toMatchObject({ x: 1000, y: 200 });
    expect(shapes[1]).toMatchObject({ x: 1300, y: 200, type: "diamond" });
    for (const s of skeleton) {
      expect(
        (s as { customData?: { agentRunId?: string } }).customData?.agentRunId,
      ).toBe("run-1");
    }
  });

  it("uses the route ELK worked out between two new shapes, moved to the origin", () => {
    const routed = {
      ...layout,
      routes: {
        0: [
          { x: 140, y: 35 },
          { x: 220, y: 35 },
          { x: 220, y: 90 },
          { x: 300, y: 90 },
        ],
      },
    };
    const { skeleton } = build([{ from: "a", to: "b" }], { layout: routed });
    const arrow = skeleton.find((s) => s.type === "arrow") as unknown as {
      x: number;
      y: number;
      points: number[][];
    };
    expect(arrow).toMatchObject({ x: 1140, y: 235 });
    expect(arrow.points).toEqual([
      [0, 0],
      [80, 0],
      [80, 55],
      [160, 55],
    ]);
  });

  it("binds arrows between new shapes and labels them", () => {
    const { skeleton } = build([{ from: "a", to: "b", label: "yes" }]);
    const arrow = skeleton.find((s) => s.type === "arrow") as unknown as {
      start: { id: string };
      end: { id: string };
      label: { text: string };
    };
    expect(arrow.start.id).toMatch(/^new-a-/);
    expect(arrow.end.id).toMatch(/^new-b-/);
    expect(arrow.label.text).toBe("yes");
  });

  it("leaves the binding to an existing element for attachExistingBindings and reaches its edge", () => {
    const { skeleton, existingBindings } = build([
      { from: "a", to: toAlias("auth") },
    ]);
    const arrow = skeleton.find((s) => s.type === "arrow") as unknown as Record<
      string,
      unknown
    >;
    expect(arrow.end).toBeUndefined();
    expect(existingBindings).toEqual([
      { arrowId: arrow.id, side: "end", elementId: "auth" },
    ]);
  });

  it("makes stickies yellow sticky notes", () => {
    const { skeleton } = buildDiagramSkeleton({
      layout: {
        positions: { s: { x: 0, y: 0, w: 120, h: 120 } },
        size: { w: 120, h: 120 },
        routes: {},
      },
      nodes: [{ id: "s", label: "Idea", shape: "sticky" }],
      edges: [],
      origin: { x: 0, y: 0 },
      existing: scene,
      newId,
    });
    expect(skeleton[0]).toMatchObject({
      type: "rectangle",
      backgroundColor: "#ffec99",
      customData: { kind: "sticky" },
    });
  });

  it("wraps the shapes in a titled frame when asked", () => {
    const { skeleton, shapeIds } = build([{ from: "a", to: "b" }], {
      frame: "Signup flow",
    });
    const frame = skeleton.find((s) => s.type === "frame") as unknown as {
      name: string;
      children: string[];
    };
    expect(frame.name).toBe("Signup flow");
    expect(frame.children).toEqual(
      expect.arrayContaining(Object.values(shapeIds)),
    );
  });

  it("refuses an edge to something that is neither a node nor an element on the board", () => {
    expect(() => build([{ from: "a", to: "ghost" }])).toThrowError(
      /Unknown element "ghost"/,
    );
  });
});

describe("buildDiagramSkeleton styling", () => {
  const styled = buildDiagramSkeleton({
    layout: {
      positions: {
        a: { x: 0, y: 0, w: 140, h: 70 },
        b: { x: 300, y: 0, w: 140, h: 70 },
        c: { x: 600, y: 0, w: 200, h: 120 },
      },
      size: { w: 800, h: 120 },
      routes: {},
    },
    nodes: [
      { id: "a", label: "Start", kind: "start" },
      { id: "b", label: "Order\n---\n+ id", kind: "class" },
      { id: "c", label: "Pick", shape: "diamond", color: "red" },
    ],
    edges: [
      { from: "a", to: "b", style: "dashed", arrowhead: "triangle_outline" },
      { from: "b", to: "c", label: "yes" },
    ],
    origin: { x: 0, y: 0 },
    existing: scene,
    newId,
  }).skeleton as unknown as Array<Record<string, unknown>>;

  it("draws clean shapes: no sketchy wobble, a solid coloured fill and rounded corners on boxes", () => {
    const [start, klass, pick] = styled;
    for (const s of [start, klass, pick]) {
      expect(s.roughness).toBe(0);
      expect(s.fillStyle).toBe("solid");
    }
    expect(start).toMatchObject({
      type: "ellipse",
      backgroundColor: "#b2f2bb",
      strokeColor: "#2f9e44",
    });
    expect(klass).toMatchObject({ type: "rectangle", roundness: { type: 3 } });
    expect(pick).toMatchObject({ type: "diamond", backgroundColor: "#ffc9c9" });
  });

  it("sets a plain typeface on labels and left-aligns a class box", () => {
    const [start, klass] = styled;
    expect((start.label as { fontFamily: number }).fontFamily).toBe(FONT_CLEAN);
    expect((klass.label as { textAlign: string }).textAlign).toBe("left");
  });

  it("gives each edge its line style and arrowheads, with straight clean lines", () => {
    const [, , , dashed, plain] = styled;
    expect(dashed).toMatchObject({
      strokeStyle: "dashed",
      endArrowhead: "triangle_outline",
      startArrowhead: null,
      roughness: 0,
    });
    expect(plain).toMatchObject({
      strokeStyle: "solid",
      endArrowhead: "arrow",
    });
  });
});

describe("attachExistingBindings", () => {
  it("binds the arrow to the existing element and records the arrow on it, without mutating the input", () => {
    const current = checkoutBoard();
    const auth = current.find((e) => e.id === "auth")!;
    const arrow = {
      ...current.find((e) => e.id === "a1")!,
      id: "new-arrow",
      startBinding: null,
      endBinding: null,
    };
    const out = attachExistingBindings([arrow], current, [
      { arrowId: "new-arrow", side: "end", elementId: "auth" },
    ]);
    expect(
      (out.created[0] as unknown as { endBinding: { elementId: string } })
        .endBinding.elementId,
    ).toBe("auth");
    const updated = out.current.find((e) => e.id === "auth")!;
    expect(updated.boundElements).toContainEqual({
      id: "new-arrow",
      type: "arrow",
    });
    expect(updated.version).toBeGreaterThan(auth.version);
    expect(auth.boundElements).not.toContainEqual({
      id: "new-arrow",
      type: "arrow",
    });
  });
});

describe("chooseOrigin by a shared name", () => {
  it("places beside the frame when a frame and a shape inside it share a name, instead of failing as ambiguous", () => {
    const board = [
      el({
        id: "f",
        type: "frame",
        name: "Library",
        x: 0,
        y: 0,
        width: 300,
        height: 400,
      }),
      ...labelled("n", "Library", { frameId: "f", x: 20, y: 20 }),
    ];
    expect(() =>
      chooseOrigin(board, { w: 200, h: 200 }, "Library"),
    ).not.toThrow();
    const spot = chooseOrigin(board, { w: 200, h: 200 }, "Library");
    expect(spot.x).toBeGreaterThanOrEqual(300);
  });

  it("still refuses two unrelated elements with similar names", () => {
    const board = [
      ...labelled("a", "Library one", { x: 0, y: 0 }),
      ...labelled("b", "Library two", { x: 400, y: 0 }),
    ];
    expect(() =>
      chooseOrigin(board, { w: 200, h: 200 }, "Library"),
    ).toThrowError(/ambiguous/);
  });
});

describe("chooseOrigin", () => {
  it("starts at the origin on an empty board", () => {
    expect(chooseOrigin([], { w: 400, h: 200 })).toEqual({ x: 0, y: 0 });
  });

  it("puts a new diagram where it covers nothing", () => {
    const board = checkoutBoard();
    const size = { w: 400, h: 200 };
    const spot = chooseOrigin(board, size);
    const rect = { ...spot, ...size };
    const bounds = sceneBounds(board)!;
    expect(
      rectsOverlap({ x: rect.x, y: rect.y, w: rect.w, h: rect.h }, bounds),
    ).toBe(false);
  });

  it("keeps the padding of a titled frame clear of everything else", () => {
    const board = checkoutBoard();
    const size = { w: 400, h: 200 };
    const pad = { x: 30, top: 60, bottom: 30 };
    const spot = chooseOrigin(board, size, undefined, pad);
    const framed = {
      x: spot.x - pad.x,
      y: spot.y - pad.top,
      w: size.w + pad.x * 2,
      h: size.h + pad.top + pad.bottom,
    };
    expect(rectsOverlap(framed, sceneBounds(board)!)).toBe(false);
  });

  it("places a framed diagram beside a named element without covering the frame that holds it", () => {
    const board = checkoutBoard();
    const size = { w: 400, h: 200 };
    const pad = { x: 30, top: 60, bottom: 30 };
    const spot = chooseOrigin(board, size, "Auth Service", pad);
    const framed = {
      x: spot.x - pad.x,
      y: spot.y - pad.top,
      w: size.w + pad.x * 2,
      h: size.h + pad.top + pad.bottom,
    };
    const checkout = buildSceneIndex(board).items.find(
      (i) => i.label === "Checkout service",
    )!;
    const frameBox = {
      x: checkout.raw.x,
      y: checkout.raw.y,
      w: checkout.raw.width,
      h: checkout.raw.height,
    };
    expect(rectsOverlap(framed, frameBox)).toBe(false);
  });

  it("places it beside a named element", () => {
    const board = checkoutBoard();
    const spot = chooseOrigin(board, { w: 400, h: 200 }, "Auth Service");
    expect(spot.x).toBeGreaterThan(100);
  });
});
