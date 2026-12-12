import { FONT_CLEAN, FONT_SKETCH } from "../../utils/diagram-style";
import { describe, expect, it } from "vitest";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import { checkoutBoard, el, labelled, link } from "../../utils/fixtures";
import { toAlias } from "../../utils/scene-index";
import { deleteElements } from "./delete-elements.tools";
import { disconnect } from "./disconnect.tools";
import { moveIntoFrame } from "./move-into-frame.tools";
import { updateElements } from "./update-elements.tools";

const ctx = (elements: ExcalidrawElement[] = checkoutBoard()) => ({
  elements,
  selectedIds: [] as string[],
});
const byId = (list: readonly ExcalidrawElement[], id: string) =>
  list.find((e) => e.id === id) as unknown as Record<string, unknown>;

describe("updateElements", () => {
  it("renames a shape through its bound text, without touching the input", () => {
    const input = ctx();
    const out = updateElements(input, {
      updates: [{ id: "Auth Service", label: "Identity" }],
    });
    expect(byId(out.elements, "auth-text").originalText).toBe("Identity");
    expect(String(byId(out.elements, "auth-text").text)).toContain("Identity");
    expect(out.changedIds).toContain(toAlias("auth"));
    expect(byId(input.elements, "auth-text").originalText).toBe("Auth Service");
  });

  it("wraps a long label and grows the box to fit it", () => {
    const long =
      "A very long label that needs to wrap over several lines inside the box";
    const out = updateElements(ctx(), {
      updates: [{ id: "Cache", label: long }],
    });
    expect(String(byId(out.elements, "cache-text").text)).toContain("\n");
    expect(Number(byId(out.elements, "cache").height)).toBeGreaterThan(60);
  });

  it("recolours a shape and makes the fill solid", () => {
    const out = updateElements(ctx(), {
      updates: [
        {
          id: toAlias("cache"),
          strokeColor: "#2f9e44",
          backgroundColor: "#ffec99",
        },
      ],
    });
    expect(byId(out.elements, "cache")).toMatchObject({
      strokeColor: "#2f9e44",
      backgroundColor: "#ffec99",
      fillStyle: "solid",
    });
  });

  it("renames a frame and a free text element", () => {
    const scene = [
      ...checkoutBoard(),
      el({ id: "note", type: "text", text: "Old", originalText: "Old" }),
    ];
    const out = updateElements(ctx(scene), {
      updates: [
        { id: "Sprint retro", label: "Retro 12" },
        { id: toAlias("note"), label: "New" },
      ],
    });
    expect(byId(out.elements, "f-retro").name).toBe("Retro 12");
    expect(byId(out.elements, "note").originalText).toBe("New");
  });

  it("says so when a shape has no text to change", () => {
    const scene = [el({ id: "r", type: "rectangle" })];
    expect(() =>
      updateElements(ctx(scene), {
        updates: [{ id: toAlias("r"), label: "X" }],
      }),
    ).toThrowError(/no text/i);
  });

  it("still applies the rest of a batch when one shape has no text to rename", () => {
    const scene = [
      el({ id: "empty", type: "rectangle" }),
      ...labelled("auth", "Auth"),
    ];
    const out = updateElements(ctx(scene), {
      updates: [
        { id: toAlias("empty"), label: "Cache" },
        { id: toAlias("auth"), strokeColor: "#2f9e44" },
      ],
    });
    expect(byId(out.elements, "auth").strokeColor).toBe("#2f9e44");
    expect(out.changedIds).toEqual([toAlias("auth")]);
    expect(out.summary.cannotLabel).toEqual([toAlias("empty")]);
  });

  it("recolours a shape even when its rename in the same update cannot be made", () => {
    const scene = [el({ id: "empty", type: "rectangle" })];
    const out = updateElements(ctx(scene), {
      updates: [
        { id: toAlias("empty"), label: "Cache", backgroundColor: "#ffec99" },
      ],
    });
    expect(byId(out.elements, "empty").backgroundColor).toBe("#ffec99");
    expect(out.summary.cannotLabel).toEqual([toAlias("empty")]);
  });

  it("changes the line style of an element", () => {
    const out = updateElements(ctx(), {
      updates: [{ id: "Cache", strokeStyle: "dashed" }],
    });
    expect(byId(out.elements, "cache").strokeStyle).toBe("dashed");
  });

  it("makes an element and its label look clean or sketchy", () => {
    const scene = [...labelled("a", "Auth", { roughness: 2 })];
    const clean = updateElements(ctx(scene), {
      updates: [{ id: "Auth", look: "clean" }],
    });
    expect(byId(clean.elements, "a").roughness).toBe(0);
    expect(byId(clean.elements, "a-text").fontFamily).toBe(FONT_CLEAN);
    const sketch = updateElements(ctx(clean.elements as typeof scene), {
      updates: [{ id: "Auth", look: "sketch" }],
    });
    expect(byId(sketch.elements, "a").roughness).toBe(1);
    expect(byId(sketch.elements, "a-text").fontFamily).toBe(FONT_SKETCH);
  });

  it("skips ids that are no longer on the board and still changes the rest", () => {
    const out = updateElements(ctx(), {
      updates: [
        { id: toAlias("gone"), label: "X" },
        { id: "Cache", label: "Redis" },
      ],
    });
    expect(out.summary.skipped).toEqual([toAlias("gone")]);
    expect(byId(out.elements, "cache-text").originalText).toBe("Redis");
  });

  it("fails when none of the elements are on the board any more", () => {
    expect(() =>
      updateElements(ctx(), { updates: [{ id: toAlias("gone"), label: "X" }] }),
    ).toThrowError(/None of those elements/);
  });
});

describe("deleteElements", () => {
  it("removes the element, its label and the arrows attached to it, but keeps other arrows", () => {
    const out = deleteElements(ctx(), { ids: ["Cache"] });
    for (const id of ["cache", "cache-text", "a7", "a7-text"]) {
      expect(byId(out.elements, id).isDeleted, id).toBe(true);
    }
    expect(byId(out.elements, "a2").isDeleted).toBe(false);
    expect(out.changedIds).toEqual(
      expect.arrayContaining([toAlias("cache"), toAlias("a7")]),
    );
  });

  it("deletes the live elements and reports stale ids", () => {
    const out = deleteElements(ctx(), { ids: [toAlias("nope"), "Cache"] });
    expect(out.summary.skipped).toEqual([toAlias("nope")]);
    expect(byId(out.elements, "cache").isDeleted).toBe(true);
  });

  it("fails when everything asked for is already gone", () => {
    expect(() =>
      deleteElements(ctx(), { ids: [toAlias("nope")] }),
    ).toThrowError(/None of those elements/);
  });

  it("deletes only a frame, and leaves what was inside it", () => {
    const out = deleteElements(ctx(), { ids: ["Sprint retro"] });
    expect(byId(out.elements, "f-retro").isDeleted).toBe(true);
    expect(byId(out.elements, "s1").isDeleted).toBe(false);
    expect(byId(out.elements, "s1").frameId).toBeNull();
  });

  it("forgets deleted arrows on the elements that stay", () => {
    const scene = [
      ...labelled("a", "A", {
        boundElements: [
          { id: "ar", type: "arrow" },
          { id: "a-text", type: "text" },
        ],
      }),
      ...labelled("b", "B", {
        boundElements: [
          { id: "ar", type: "arrow" },
          { id: "b-text", type: "text" },
        ],
      }),
      ...link("ar", "a", "b"),
    ];
    const out = deleteElements(ctx(scene), { ids: ["B"] });
    expect(byId(out.elements, "a").boundElements).toEqual([
      { id: "a-text", type: "text" },
    ]);
  });
});

describe("disconnect", () => {
  const scene = () => [
    ...labelled("gw", "API Gateway", {
      boundElements: [
        { id: "x1", type: "arrow" },
        { id: "x2", type: "arrow" },
        { id: "x3", type: "arrow" },
        { id: "gw-text", type: "text" },
      ],
    }),
    ...labelled("cache", "Cache", {
      boundElements: [
        { id: "x1", type: "arrow" },
        { id: "x2", type: "arrow" },
        { id: "cache-text", type: "text" },
      ],
    }),
    ...labelled("auth", "Auth", {
      boundElements: [
        { id: "x3", type: "arrow" },
        { id: "auth-text", type: "text" },
      ],
    }),
    ...link("x1", "gw", "cache", "reads"),
    ...link("x2", "cache", "gw"),
    ...link("x3", "gw", "auth"),
  ];

  it("removes the arrows between the two elements in either direction and nothing else", () => {
    const out = disconnect(ctx(scene()), { from: "API Gateway", to: "Cache" });
    for (const id of ["x1", "x1-text", "x2"])
      expect(byId(out.elements, id).isDeleted, id).toBe(true);
    expect(byId(out.elements, "x3").isDeleted).toBe(false);
    expect(byId(out.elements, "gw").boundElements).toEqual([
      { id: "x3", type: "arrow" },
      { id: "gw-text", type: "text" },
    ]);
    expect(out.changedIds).toEqual(
      expect.arrayContaining([toAlias("x1"), toAlias("x2")]),
    );
  });

  it("says so when the two are not connected", () => {
    expect(() =>
      disconnect(ctx(scene()), { from: "Cache", to: "Auth" }),
    ).toThrowError(/No arrow between/);
  });
});

describe("moveIntoFrame", () => {
  const makeFrame = (
    name: string,
    b: { x: number; y: number; w: number; h: number },
  ) =>
    el({
      id: "new-frame",
      type: "frame",
      name,
      x: b.x,
      y: b.y,
      width: b.w,
      height: b.h,
    });

  it("creates a frame around the elements when given a new name, placed before them", () => {
    const scene = [
      ...labelled("a", "A", { x: 1000, y: 1000 }),
      ...labelled("b", "B", { x: 1200, y: 1100 }),
    ];
    const out = moveIntoFrame(
      ctx(scene),
      { ids: ["A", "B"], frame: "Data" },
      { makeFrame },
    );
    expect(byId(out.elements, "a").frameId).toBe("new-frame");
    expect(byId(out.elements, "b").frameId).toBe("new-frame");
    expect(byId(out.elements, "a-text").frameId).toBe("new-frame");
    const frame = byId(out.elements, "new-frame");
    expect(Number(frame.x)).toBeLessThanOrEqual(1000);
    expect(Number(frame.x) + Number(frame.width)).toBeGreaterThanOrEqual(1300);
    expect(Number(frame.y) + Number(frame.height)).toBeGreaterThanOrEqual(1160);
    expect(out.elements.findIndex((e) => e.id === "new-frame")).toBeLessThan(
      out.elements.findIndex((e) => e.id === "a"),
    );
    expect(out.createdIds).toEqual([toAlias("new-frame")]);
  });

  it("moves elements that are outside an existing frame inside it, bound text with them", () => {
    const scene = [
      el({
        id: "box",
        type: "frame",
        name: "Box",
        x: 0,
        y: 0,
        width: 500,
        height: 300,
      }),
      ...labelled("x", "X", { x: 1000, y: 1000, width: 100, height: 60 }),
    ];
    const out = moveIntoFrame(
      ctx(scene),
      { ids: ["X"], frame: "Box" },
      { makeFrame },
    );
    const x = byId(out.elements, "x");
    expect(x.frameId).toBe("box");
    expect(Number(x.x)).toBeGreaterThanOrEqual(0);
    expect(Number(x.x) + 100).toBeLessThanOrEqual(500);
    expect(Number(x.y) + 60).toBeLessThanOrEqual(300);
    expect(Number(byId(out.elements, "x-text").x) - Number(x.x)).toBe(-1000);
    expect(out.createdIds).toEqual([]);
  });

  it("does not move elements that are already inside the frame", () => {
    const scene = [
      el({
        id: "box",
        type: "frame",
        name: "Box",
        x: 0,
        y: 0,
        width: 500,
        height: 300,
      }),
      ...labelled("x", "X", { x: 50, y: 50 }),
    ];
    const out = moveIntoFrame(
      ctx(scene),
      { ids: ["X"], frame: "Box" },
      { makeFrame },
    );
    expect(byId(out.elements, "x")).toMatchObject({
      x: 50,
      y: 50,
      frameId: "box",
    });
  });

  it("refuses to put a frame inside a frame", () => {
    expect(() =>
      moveIntoFrame(
        ctx(),
        { ids: ["Sprint retro"], frame: "Checkout service" },
        { makeFrame },
      ),
    ).toThrowError(/frame/i);
  });

  it("refuses a frame name that two frames share, listing both, instead of picking one", () => {
    const scene = [
      el({
        id: "f1",
        type: "frame",
        name: "API",
        x: 0,
        y: 0,
        width: 400,
        height: 300,
      }),
      el({
        id: "f2",
        type: "frame",
        name: "API",
        x: 900,
        y: 0,
        width: 400,
        height: 300,
      }),
      ...labelled("x", "X", { x: 2000, y: 2000 }),
    ];
    try {
      moveIntoFrame(ctx(scene), { ids: ["X"], frame: "API" }, { makeFrame });
      throw new Error("should have refused");
    } catch (err) {
      const message = (err as Error).message;
      expect(message).toMatch(/ambiguous/);
      expect(message).toContain(toAlias("f1"));
      expect(message).toContain(toAlias("f2"));
    }
  });

  it("refuses an id that is not a frame, rather than creating a frame titled with that id", () => {
    const scene = [
      ...labelled("x", "X", { x: 2000, y: 2000 }),
      ...labelled("box", "Box"),
    ];
    expect(() =>
      moveIntoFrame(
        ctx(scene),
        { ids: ["X"], frame: toAlias("box") },
        { makeFrame },
      ),
    ).toThrowError(/not a frame/);
    expect(() =>
      moveIntoFrame(
        ctx(scene),
        { ids: ["X"], frame: toAlias("gone") },
        { makeFrame },
      ),
    ).toThrowError(/not a frame/);
  });
});
