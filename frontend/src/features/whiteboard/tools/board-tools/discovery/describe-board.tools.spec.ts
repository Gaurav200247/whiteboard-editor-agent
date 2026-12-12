import { describe, expect, it } from "vitest";
import { checkoutBoard, el } from "../../utils/fixtures";
import { describeBoard } from "./describe-board.tools";

const ctx = (elements = checkoutBoard()) => ({
  elements,
  selectedIds: [] as string[],
});

describe("describeBoard", () => {
  it("counts elements by type and lists the frames with how many things they hold", () => {
    const out = describeBoard(ctx());
    expect(out.counts).toMatchObject({
      frame: 2,
      rectangle: 8,
      sticky: 6,
      arrow: 7,
    });
    expect(out.frames.map((f) => ({ name: f.name, count: f.count }))).toEqual([
      { name: "Checkout service", count: 8 },
      { name: "Sprint retro", count: 6 },
    ]);
  });

  it("lists shapes and stickies with id, label, frame and colour, but not arrows or frames", () => {
    const out = describeBoard(ctx());
    const auth = out.elements.find((e) => e.label === "Auth Service");
    expect(auth).toMatchObject({
      type: "rectangle",
      frame: "Checkout service",
    });
    expect(auth?.id).toMatch(/^el_[0-9a-f]{8}$/);
    expect(
      out.elements.some((e) => e.type === "arrow" || e.type === "frame"),
    ).toBe(false);
    expect(out.elements.find((e) => e.label === "Fast deploys")?.color).toBe(
      "yellow",
    );
    expect(out.connections).toBe(7);
  });

  it("caps the list at 80 and says how many more there are", () => {
    const many = Array.from({ length: 100 }, (_, i) =>
      el({ id: `r${i}`, type: "rectangle" }),
    );
    const out = describeBoard(ctx(many));
    expect(out.elements).toHaveLength(80);
    expect(out.more).toBe(20);
  });

  it("says plainly when the board is empty", () => {
    const out = describeBoard(ctx([]));
    expect(out.counts).toEqual({});
    expect(out.elements).toEqual([]);
    expect(out.note).toMatch(/empty/i);
  });
});
