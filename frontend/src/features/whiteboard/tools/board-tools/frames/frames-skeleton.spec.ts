import { describe, expect, it } from "vitest";
import { PALETTE } from "../../utils/diagram-style";
import { buildFramesSkeleton } from "./frames-skeleton";

let n = 0;
const newId = (name: string) => `f-${name}-${++n}`;
type Loose = Record<string, unknown> & {
  id: string;
  type: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

const build = (over: Partial<Parameters<typeof buildFramesSkeleton>[0]> = {}) =>
  buildFramesSkeleton({
    frames: [
      { title: "Went well", notes: ["Shipped on time", "Great demo"] },
      { title: "Needs work" },
      { title: "Ideas" },
    ],
    direction: "row",
    origin: { x: 100, y: 50 },
    runId: "run-1",
    newId,
    ...over,
  });

const frames = (r: ReturnType<typeof build>) =>
  (r.skeleton as unknown as Loose[]).filter((e) => e.type === "frame");

describe("buildFramesSkeleton", () => {
  it("draws one titled frame per entry, starting at the origin", () => {
    const f = frames(build());
    expect(f.map((x) => x.name)).toEqual(["Went well", "Needs work", "Ideas"]);
    expect(f[0]).toMatchObject({ x: 100, y: 50 });
  });

  it("puts frames side by side with the same top and height, and a gap between", () => {
    const [a, b, c] = frames(build());
    expect(a.y).toBe(b.y);
    expect(b.y).toBe(c.y);
    expect(a.height).toBe(b.height);
    expect(b.x).toBeGreaterThan(a.x + a.width);
    expect(c.x).toBeGreaterThan(b.x + b.width);
  });

  it("stacks frames in a column with the same left and width", () => {
    const [a, b] = frames(build({ direction: "column" }));
    expect(a.x).toBe(b.x);
    expect(a.width).toBe(b.width);
    expect(b.y).toBeGreaterThan(a.y + a.height);
  });

  it("draws no placeholder shapes in a frame with no notes", () => {
    const r = build();
    const empty = frames(r)[1] as Loose & { children: string[] };
    expect(empty.children).toEqual([]);
  });

  it("puts each note in its frame as a labelled sticky, inside the frame's edges", () => {
    const r = build();
    const sk = r.skeleton as unknown as Loose[];
    const first = frames(r)[0] as Loose & { children: string[] };
    expect(first.children).toHaveLength(2);
    for (const id of first.children) {
      const note = sk.find((e) => e.id === id) as Loose;
      expect(note.customData).toMatchObject({ kind: "sticky" });
      expect(note.x).toBeGreaterThanOrEqual(first.x);
      expect(note.x + note.width).toBeLessThanOrEqual(first.x + first.width);
      expect(note.y + note.height).toBeLessThanOrEqual(first.y + first.height);
    }
    const texts = first.children.map(
      (id) =>
        ((sk.find((e) => e.id === id) as Loose).label as { text: string }).text,
    );
    expect(texts).toEqual(["Shipped on time", "Great demo"]);
  });

  it("gives a note dark, readable text instead of the orange of its border", () => {
    const r = build();
    const sk = r.skeleton as unknown as Loose[];
    const note = sk.find((e) => e.type === "rectangle") as Loose;
    const label = note.label as { strokeColor: string };
    expect(label.strokeColor).not.toBe(note.strokeColor);
    expect(label.strokeColor).toBe(PALETTE.yellow.ink);
  });

  it("makes every frame tall enough for the fullest one, with room to add more", () => {
    const tall = build({
      frames: [
        { title: "A", notes: ["1", "2", "3", "4", "5", "6"] },
        { title: "B" },
      ],
    });
    const short = build({ frames: [{ title: "A" }, { title: "B" }] });
    expect(frames(tall)[1].height).toBe(frames(tall)[0].height);
    expect(frames(tall)[0].height).toBeGreaterThan(frames(short)[0].height);
    expect(frames(short)[0].height).toBeGreaterThanOrEqual(300);
  });

  it("reports the overall size and tags everything with the run", () => {
    const r = build();
    const [a, , c] = frames(r);
    expect(r.size.w).toBe(c.x + c.width - a.x);
    for (const e of r.skeleton as unknown as Loose[])
      expect((e.customData as { agentRunId: string }).agentRunId).toBe("run-1");
  });
});
